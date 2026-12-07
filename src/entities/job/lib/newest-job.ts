import type { Job } from '../model/job';
import { isJobFinal } from './job-status-view';

function isNewer(copy: Job, current: Job): boolean {
	const diff = Date.parse(copy.updatedAt) - Date.parse(current.updatedAt);
	if (diff !== 0) return diff > 0;
	// Two writes can share a millisecond: on a tie the final copy wins, as for socket events.
	return isJobFinal(copy.status) || !isJobFinal(current.status);
}

export function newestJob(
	job: Job,
	...copies: (Job | null | undefined)[]
): Job {
	return copies.reduce<Job>(
		(newest, copy) =>
			copy && copy.id === newest.id && isNewer(copy, newest) ? copy : newest,
		job,
	);
}
