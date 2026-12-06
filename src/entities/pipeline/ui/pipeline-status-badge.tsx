import { Badge } from '@/shared/ui';

import { pipelineStatusView } from '../lib/pipeline-status-view';
import type { PipelineStatus } from '../model/pipeline-status';

interface PipelineStatusBadgeProps {
	status: PipelineStatus;
	className?: string;
}

export function PipelineStatusBadge({
	status,
	className,
}: PipelineStatusBadgeProps) {
	const { label, tone } = pipelineStatusView(status);

	return (
		<Badge tone={tone} className={className}>
			{label}
		</Badge>
	);
}
