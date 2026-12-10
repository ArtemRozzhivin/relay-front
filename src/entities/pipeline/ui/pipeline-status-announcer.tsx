import type { JSX } from 'react';

import { StatusAnnouncer } from '@/shared/ui';

import { pipelineStatusView } from '../lib/pipeline-status-view';
import type { PipelineStatus } from '../model/pipeline-status';

type PipelineStatusAnnouncerProps = {
	status: PipelineStatus;
};

export function PipelineStatusAnnouncer({
	status,
}: PipelineStatusAnnouncerProps): JSX.Element {
	return (
		<StatusAnnouncer
			message={`Pipeline status: ${pipelineStatusView(status).label}`}
		/>
	);
}
