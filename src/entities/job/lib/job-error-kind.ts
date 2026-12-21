import type { Job } from '../model/job';
import { jobStatusView } from './job-status-view';

export type JobErrorKind = 'retrying' | 'failed';

export function jobErrorKind(
	job: Pick<
		Job,
		'status' | 'error' | 'cancelRequested' | 'attempts' | 'maxAttempts'
	>,
): JobErrorKind | null {
	const status = jobStatusView(job);
	if (status.state === 'retrying' && status.detail !== null) return 'retrying';
	if (job.status === 'DEAD_LETTERED' && job.error !== null) return 'failed';
	return null;
}
