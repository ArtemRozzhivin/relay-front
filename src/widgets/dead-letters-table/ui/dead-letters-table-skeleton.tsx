import type { JSX } from 'react';

import { TableSkeleton } from '@/shared/ui';

import { deadLettersTableColumns } from '../config';

const LOADING_LABEL = 'Loading failed jobs…';

type DeadLettersTableSkeletonProps = {
	showPipelineLink?: boolean;
	className?: string;
};

export function DeadLettersTableSkeleton({
	showPipelineLink = true,
	className,
}: DeadLettersTableSkeletonProps): JSX.Element {
	return (
		<TableSkeleton
			columns={deadLettersTableColumns(showPipelineLink)}
			loadingLabel={LOADING_LABEL}
			className={className}
		/>
	);
}
