import type { Job } from '../model/job';
import { isJobFinal } from '../model/job-status';

type JobVersion = Pick<Job, 'status' | 'updatedAt'>;

export function isNewerJobCopy(copy: JobVersion, current: JobVersion): boolean {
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
			copy && copy.id === newest.id && isNewerJobCopy(copy, newest)
				? copy
				: newest,
		job,
	);
}
