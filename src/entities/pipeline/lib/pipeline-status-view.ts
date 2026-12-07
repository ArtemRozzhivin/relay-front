import type { BadgeTone } from '@/shared/ui';

import {
	PIPELINE_STATUS_LABELS,
	PIPELINE_STATUS_TONES,
} from '../config/pipeline-labels';
import {
	FINAL_PIPELINE_STATUSES,
	type FinalPipelineStatus,
	type PipelineStatus,
} from '../model/pipeline-status';

export type PipelineStatusView = {
	label: string;
	tone: BadgeTone;
};

export function isPipelineFinal(
	status: PipelineStatus,
): status is FinalPipelineStatus {
	return (FINAL_PIPELINE_STATUSES as readonly PipelineStatus[]).includes(
		status,
	);
}

export function pipelineStatusView(status: PipelineStatus): PipelineStatusView {
	const label: string | undefined = PIPELINE_STATUS_LABELS[status];

	return label === undefined
		? { label: String(status), tone: 'neutral' }
		: { label, tone: PIPELINE_STATUS_TONES[status] };
}
