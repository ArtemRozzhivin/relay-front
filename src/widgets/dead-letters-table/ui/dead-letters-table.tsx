'use client';

import type { JSX, ReactNode } from 'react';

import type { Job } from '@/entities/job';

import { cn } from '@/shared/lib';
import { LoadMoreButton, Table, TableBody } from '@/shared/ui';

import { DeadLetterRow } from './dead-letter-row';
import { DeadLettersTableHeader } from './dead-letters-table-header';

const TABLE_LABEL = 'Failed jobs';

export type DeadLettersTableProps = {
	items: readonly Job[];
	emptyState: ReactNode;
	hasMore?: boolean;
	isLoadingMore?: boolean;
	isRefreshing?: boolean;
	onLoadMore?: () => void;
	retryWarning?: (job: Job) => ReactNode | undefined;
	showPipelineLink?: boolean;
	label?: string;
	className?: string;
};

export function DeadLettersTable({
	items,
	emptyState,
	hasMore = false,
	isLoadingMore = false,
	isRefreshing = false,
	onLoadMore,
	retryWarning,
	showPipelineLink = true,
	label = TABLE_LABEL,
	className,
}: DeadLettersTableProps): JSX.Element {
	if (items.length === 0) return <div className={className}>{emptyState}</div>;

	return (
		<div className={cn('flex flex-col gap-4', className)}>
			<Table aria-label={label}>
				<DeadLettersTableHeader showPipelineLink={showPipelineLink} />
				<TableBody>
					{items.map((job) => (
						<DeadLetterRow
							key={job.id}
							job={job}
							retryWarning={retryWarning?.(job)}
							showPipelineLink={showPipelineLink}
						/>
					))}
				</TableBody>
			</Table>
			{onLoadMore ? (
				<LoadMoreButton
					hasMore={hasMore}
					isLoadingMore={isLoadingMore}
					isRefreshing={isRefreshing}
					onLoadMore={onLoadMore}
					loadedCount={items.length}
					className="self-center"
				/>
			) : null}
		</div>
	);
}
