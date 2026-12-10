import type { Job } from '../model/job';
import type { JobUpdatedEvent } from '../model/job-updated-event';

export type JobEventFields = Pick<
	Job,
	| 'status'
	| 'attempts'
	| 'updatedAt'
	| 'result'
	| 'error'
	| 'progress'
	| 'cancelRequested'
>;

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
