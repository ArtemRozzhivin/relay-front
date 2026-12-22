import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';

import type { InvalidationTag } from '@/shared/api';

import { jobApi } from '../api/job';
import { DEAD_LETTERS_TAG, JOB_LIST_TAG } from '../api/job-tags';
import { jobEventFields } from '../lib/job-event-fields';
import { isNewerJobCopy } from '../lib/newest-job';
import { rememberEarlyJobEvent } from './early-job-events';
import type { Job } from './job';
import { isJobFinal, JOB_STATUSES, type JobStatus } from './job-status';
import type { JobUpdatedEvent } from './job-updated-event';
import {
	type JobCacheState,
	selectCountsSomeDeadLetter,
	selectLoadedJobLists,
} from './select-loaded-job-list-pages';

export type ApplyJobEventThunk = ThunkAction<
	InvalidationTag[],
	JobCacheState,
	unknown,
	UnknownAction
>;

function isKnownStatus(status: string): status is JobStatus {
	return (JOB_STATUSES as readonly string[]).includes(status);
}

function appliesTo(copy: Job, event: JobUpdatedEvent): boolean {
	return isNewerJobCopy(event, copy);
}

function leavesDeadLetters(copy: Job, event: JobUpdatedEvent): boolean {
	return copy.status === 'DEAD_LETTERED' && event.status !== 'DEAD_LETTERED';
}

// Relay's re-drive sends QUEUED with a fresh budget of attempts, as a new job does: they can't be told apart.
const mayBeRedriven = (event: JobUpdatedEvent): boolean =>
	event.status === 'QUEUED' && event.attempts === 0;

function patchesRow(row: Job, event: JobUpdatedEvent): boolean {
	return (
		row.id === event.id && row.status === event.status && appliesTo(row, event)
	);
}

export const applyJobEvent =
	(event: JobUpdatedEvent): ApplyJobEventThunk =>
	(dispatch, getState) => {
		if (!isKnownStatus(event.status)) return [JOB_LIST_TAG, DEAD_LETTERS_TAG];

		const state = getState();
		const fields = jobEventFields(event);
		let held = false;
		let applied = false;
		let statusChanged = false;
		let leftDeadLetters = false;
		let turnedFinal = false;

		const detailsEntry = jobApi.endpoints.getJob.select(event.id)(state);
		const details = detailsEntry.data;
		// Its answer may predate this event, and a final job sends no more events to correct it.
		const detailsLoadingFinal =
			details === undefined &&
			detailsEntry.isLoading &&
			isJobFinal(event.status);
		if (details !== undefined) {
			held = true;
			if (appliesTo(details, event)) {
				applied = true;
				statusChanged = details.status !== event.status;
				leftDeadLetters = leavesDeadLetters(details, event);
				turnedFinal = isJobFinal(event.status) && !isJobFinal(details.status);
				dispatch(
					jobApi.util.updateQueryData('getJob', event.id, (draft) => {
						Object.assign(draft, fields);
					}),
				);
			}
		} else {
			// An action's answer may still be on its way, and it must not undo this event.
			rememberEarlyJobEvent(event);
		}

		for (const list of selectLoadedJobLists(state)) {
			const rows = list.pages
				.flatMap(({ items }) => items)
				.filter((row) => row.id === event.id);
			if (rows.length === 0) continue;

			held = true;
			const applying = rows.filter((row) => appliesTo(row, event));
			if (applying.length > 0) applied = true;
			if (applying.some((row) => row.status !== event.status)) {
				statusChanged = true;
			}
			if (applying.some((row) => leavesDeadLetters(row, event))) {
				leftDeadLetters = true;
			}
			if (applying.some((row) => row.status === event.status)) {
				dispatch(
					list.patch((draft) => {
						for (const { items } of draft.pages) {
							for (const row of items) {
								if (patchesRow(row, event)) Object.assign(row, fields);
							}
						}
					}),
				);
			}
		}

		const tags: InvalidationTag[] = [];
		if (!held || statusChanged) tags.push(JOB_LIST_TAG);
		// Not only on a changed status: a job list's refetch can show a new dead letter before its event.
		const joinedDeadLetters =
			event.status === 'DEAD_LETTERED' && (!held || applied);
		// No copy shows it leaving, yet the counts include every dead letter, not only the loaded ones.
		const mayHaveLeftUnseen =
			!held && mayBeRedriven(event) && selectCountsSomeDeadLetter(state);
		if (joinedDeadLetters || leftDeadLetters || mayHaveLeftUnseen) {
			tags.push(DEAD_LETTERS_TAG);
		}
		if (turnedFinal || detailsLoadingFinal) {
			tags.push({ type: 'Job', id: event.id });
		}
		return tags;
	};
