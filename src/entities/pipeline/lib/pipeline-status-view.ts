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

/** What a pipeline's status badge shows. */
export type PipelineStatusView = {
	/** Always rendered: the tone's colour and icon only repeat it. */
	label: string;
	tone: BadgeTone;
};

/**
 * Whether a pipeline has finished: anything but `RUNNING`. Final for good: a
 * batch retried afterwards moves `jobs` counts only, never the status or the
 * summary (`docs/relay/domain.md:231-236`).
 */
export function isPipelineFinal(
	status: PipelineStatus,
): status is FinalPipelineStatus {
	return (FINAL_PIPELINE_STATUSES as readonly PipelineStatus[]).includes(
		status,
	);
}

/**
 * A pipeline's status badge: Running, Completed, Completed with errors, Failed
 * (X-BADGE-02).
 *
 * @param status - The pipeline's `status`.
 * @returns The label and tone; a status this app doesn't know yet shows as it
 *   is, in the neutral tone.
 */
export function pipelineStatusView(status: PipelineStatus): PipelineStatusView {
	const label: string | undefined = PIPELINE_STATUS_LABELS[status];

	return label === undefined
		? { label: String(status), tone: 'neutral' }
		: { label, tone: PIPELINE_STATUS_TONES[status] };
}
