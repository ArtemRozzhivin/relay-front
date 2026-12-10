import type { JobStatus } from '@/entities/job/@x/pipeline';

import type { Pipeline } from '../model/pipeline';

const UNFINISHED_JOB_STATUSES: readonly JobStatus[] = ['QUEUED', 'RUNNING'];

// A batch retried after its pipeline went final moves the counts, never the status.
export function isPipelineUnfinished({ status, jobs }: Pipeline): boolean {
	return (
		status === 'RUNNING' ||
		Object.values(jobs).some((byStatus) =>
			UNFINISHED_JOB_STATUSES.some(
				(jobStatus) => (byStatus?.[jobStatus] ?? 0) > 0,
			),
		)
	);
}
