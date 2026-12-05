import type { Job } from '../model/job';

/**
 * Whether to offer **Cancel** (JOB-06): `QUEUED` or `RUNNING`, no cancel asked
 * for yet, no committed effect, and not `pipeline.finalize`
 * (`docs/relay/domain.md:131-134`). The `effectCommitted` rule is DC12: a
 * `CHARGE` whose payment happened is never cancelled, only finished by its
 * handler as a success (`relay-api/src/jobs/engine/job-transition.service.ts:332-366`).
 * While a cancel is pending the job shows Stopping… instead (`isStopping`).
 *
 * A page may hide Cancel in more cases (a pipeline's import, U13); this is the
 * job's own rule only.
 */
export function canCancel(
	job: Pick<Job, 'type' | 'status' | 'cancelRequested' | 'effectCommitted'>,
): boolean {
	return (
		(job.status === 'QUEUED' || job.status === 'RUNNING') &&
		!job.cancelRequested &&
		!job.effectCommitted &&
		job.type !== 'pipeline.finalize'
	);
}

/** Whether to offer **Retry**: only a `DEAD_LETTERED` job comes back (JOB-08). */
export function canRetry(job: Pick<Job, 'status'>): boolean {
	return job.status === 'DEAD_LETTERED';
}

/**
 * Whether to offer **Start over** (`?from=start`), a secondary action beside
 * Retry: only for a dead-lettered `import.csv`, which resumes from its last
 * saved batch otherwise (JOB-09; `docs/relay/domain.md:146-148`).
 */
export function canStartOver(job: Pick<Job, 'type' | 'status'>): boolean {
	return canRetry(job) && job.type === 'import.csv';
}

/**
 * Whether to offer **Download error report** (JOB-11): a `SUCCEEDED`
 * `import.csv` with `result.invalid > 0`. An import dead-lettered as
 * `IMPORT_MOSTLY_INVALID` leaves no report (`docs/relay/api.md` §3).
 */
export function canDownloadErrorReport(job: Job): boolean {
	return (
		job.type === 'import.csv' &&
		job.status === 'SUCCEEDED' &&
		job.result !== null &&
		job.result.invalid > 0
	);
}
