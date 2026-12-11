import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';

import { type InvalidationTag, LIST_TAG_ID } from '@/shared/api';

import { jobApi } from '../api/job';
import { jobEventFields } from '../lib/job-event-fields';
import { isJobFinal } from '../lib/job-status-view';
import { isNewerJobCopy } from '../lib/newest-job';
import { rememberEarlyJobEvent } from './early-job-events';
import type { Job } from './job';
import { JOB_STATUSES, type JobStatus } from './job-status';
import type { JobUpdatedEvent } from './job-updated-event';
import {
	type JobCacheState,
	selectLoadedJobLists,
} from './select-loaded-job-list-pages';

export type ApplyJobEventThunk = ThunkAction<
	InvalidationTag[],
	JobCacheState,
	unknown,
	UnknownAction
>;

const JOB_LIST_TAG = { type: 'Job', id: LIST_TAG_ID } as const;

function isKnownStatus(status: string): status is JobStatus {
	return (JOB_STATUSES as readonly string[]).includes(status);
}

function appliesTo(copy: Job, event: JobUpdatedEvent): boolean {
	return isNewerJobCopy(event, copy);
}

function patchesRow(row: Job, event: JobUpdatedEvent): boolean {
	return (
		row.id === event.id && row.status === event.status && appliesTo(row, event)
	);
}

export const applyJobEvent =
	(event: JobUpdatedEvent): ApplyJobEventThunk =>
	(dispatch, getState) => {
		if (!isKnownStatus(event.status)) return [JOB_LIST_TAG];

		const state = getState();
		const fields = jobEventFields(event);
		let held = false;
		let statusChanged = false;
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
				statusChanged = details.status !== event.status;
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
			if (applying.some((row) => row.status !== event.status)) {
				statusChanged = true;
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
		if (turnedFinal || detailsLoadingFinal) {
			tags.push({ type: 'Job', id: event.id });
		}
		return tags;
	};
