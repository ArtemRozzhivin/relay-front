import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';

import type { InvalidationTag } from '@/shared/api';

import { jobApi } from '../api/job';
import { isJobFinal } from '../lib/job-status-view';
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

type EventFields = Pick<
	Job,
	| 'status'
	| 'attempts'
	| 'updatedAt'
	| 'result'
	| 'error'
	| 'progress'
	| 'cancelRequested'
>;

const JOB_LIST_TAG = { type: 'Job', id: 'LIST' } as const;

function isKnownStatus(status: string): status is JobStatus {
	return (JOB_STATUSES as readonly string[]).includes(status);
}

// Absent means null: a retry clears the error by leaving it out.
function eventFields(event: JobUpdatedEvent): EventFields {
	return {
		status: event.status,
		attempts: event.attempts,
		updatedAt: event.updatedAt,
		result: event.result ?? null,
		error: event.error ?? null,
		progress: event.progress ?? null,
		cancelRequested: event.cancelRequested ?? false,
	};
}

// Two writes in one millisecond tie: a final status then outlives a non-final one.
function appliesTo(
	copy: Pick<Job, 'status' | 'updatedAt'>,
	event: JobUpdatedEvent,
): boolean {
	const copyAt = Date.parse(copy.updatedAt);
	const eventAt = Date.parse(event.updatedAt);
	if (eventAt !== copyAt) return eventAt > copyAt;

	return isJobFinal(event.status) || !isJobFinal(copy.status);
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
		const fields = eventFields(event);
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
