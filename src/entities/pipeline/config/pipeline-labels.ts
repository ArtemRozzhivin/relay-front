import type { BadgeTone } from '@/shared/ui';

import type { PipelineStatus } from '../model/pipeline-status';

/** A pipeline status's UI name (X-BADGE-02). */
export const PIPELINE_STATUS_LABELS: Record<PipelineStatus, string> = {
	RUNNING: 'Running',
	COMPLETED: 'Completed',
	COMPLETED_WITH_ERRORS: 'Completed with errors',
	FAILED: 'Failed',
};

/** Each pipeline status's badge tone. */
export const PIPELINE_STATUS_TONES: Record<PipelineStatus, BadgeTone> = {
	RUNNING: 'running',
	COMPLETED: 'done',
	COMPLETED_WITH_ERRORS: 'completed-with-errors',
	FAILED: 'failed',
};
