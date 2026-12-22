import type { Job } from '../model/job';
import { isJobFinal } from '../model/job-status';
import type { JobUpdatedEvent } from '../model/job-updated-event';
import { isNewerJobCopy } from './newest-job';

const JOB_EVENT_FIELDS = [
	'status',
	'attempts',
	'updatedAt',
	'result',
	'error',
	'progress',
	'cancelRequested',
] as const satisfies readonly (keyof Job)[];

export type JobEventFields = Pick<Job, (typeof JOB_EVENT_FIELDS)[number]>;

// Absent means null: a retry clears the error by leaving it out.
export function jobEventFields(event: JobUpdatedEvent): JobEventFields {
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

type JobStep = Pick<Job, 'status' | 'attempts'>;

// An event carries neither: startedAt moves when an attempt starts, finishedAt when the job ends or is retried.
export function movesJobTimes(from: JobStep, to: JobStep): boolean {
	const starts =
		to.status === 'RUNNING' &&
		(from.status !== 'RUNNING' || from.attempts !== to.attempts);
	return starts || isJobFinal(to.status) !== isJobFinal(from.status);
}

// A read sent before an event that landed meanwhile brings the fields events lack, not an older state.
export function mergeJobAnswer(cached: Job, answer: Job): Job | undefined {
	if (isNewerJobCopy(answer, cached)) return answer;

	const lacking: Partial<Job> = { ...answer };
	for (const field of JOB_EVENT_FIELDS) delete lacking[field];
	Object.assign(cached, lacking);
	return undefined;
}
