import type { Job } from '../model/job';

export function attemptsLabel(
	job: Pick<Job, 'attempts' | 'maxAttempts'>,
): string {
	// `attempts` can exceed `maxAttempts`: a start cut short by a crashed worker isn't held against the budget.
	const shown = Math.min(Math.max(job.attempts, 0), job.maxAttempts);

	return `${shown} of ${job.maxAttempts}`;
}
