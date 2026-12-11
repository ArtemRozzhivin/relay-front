'use client';

import type { JSX, ReactNode } from 'react';

import type { Job } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { cn } from '@/shared/lib';
import type { RelayError } from '@/shared/types';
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
	// Shown by the caller; a rate limit in it holds Load more until the wait ends.
	error?: RelayError | null;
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
	error = null,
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
					retryAfterSeconds={rateLimitWait(error)}
					requestId={error?.requestId}
					className="self-center"
				/>
			) : null}
		</div>
	);
}
