import type { Job } from '../model/job';

/**
 * A job's attempts as "n of m" (X-ATT-01).
 *
 * `attempts` can exceed `maxAttempts`: every start counts, but a start cut
 * short by a crashed worker isn't held against the budget, so the queue may
 * start the job again. Show `min(attempts, maxAttempts)`
 * (`docs/relay/domain.md:80-82`).
 *
 * @param job - The job's `attempts` and `maxAttempts`.
 * @returns `"2 of 5"`; `"5 of 5"` for 7 attempts out of 5.
 */
export function attemptsLabel(
	job: Pick<Job, 'attempts' | 'maxAttempts'>,
): string {
	const shown = Math.min(Math.max(job.attempts, 0), job.maxAttempts);

	return `${shown} of ${job.maxAttempts}`;
}
