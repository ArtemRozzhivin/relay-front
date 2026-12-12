import type { Pipeline } from '../model/pipeline';
import { deadLetteredCount } from './count-batch-stage';
import { isPipelineFinal } from './pipeline-status-view';

// A final pipeline's summary step succeeded: it is what wrote the status.
export function isSummaryStepFailed({
	status,
	jobs,
}: Pick<Pipeline, 'status' | 'jobs'>): boolean {
	return (
		!isPipelineFinal(status) && deadLetteredCount(jobs, 'pipeline.finalize') > 0
	);
}
