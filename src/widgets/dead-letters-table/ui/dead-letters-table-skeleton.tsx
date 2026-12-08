import type { JSX } from 'react';

import {
	Skeleton,
	Table,
	TableBody,
	TableCell,
	TableRow,
	Text,
} from '@/shared/ui';

import {
	deadLettersTableColumns,
	DeadLettersTableHeader,
} from './dead-letters-table-header';

const SKELETON_ROWS = 5;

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
		<div className={className} aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{LOADING_LABEL}
			</Text>
			<Table aria-hidden="true">
				<DeadLettersTableHeader showPipelineLink={showPipelineLink} />
				<TableBody>
					{Array.from({ length: SKELETON_ROWS }, (_, row) => (
						<TableRow key={row}>
							{deadLettersTableColumns(showPipelineLink).map((column) => (
								<TableCell key={column}>
									<Skeleton className="h-4 w-full min-w-16" />
								</TableCell>
							))}
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}
