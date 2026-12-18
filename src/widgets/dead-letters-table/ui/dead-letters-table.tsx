'use client';

import type { JSX, ReactNode } from 'react';

import type { Job } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { cn } from '@/shared/lib';
import type { RelayError } from '@/shared/types';
import {
	LoadMoreButton,
	PanelFooter,
	Table,
	TableBody,
	TableColumnsHeader,
} from '@/shared/ui';

import { deadLettersTableColumns } from '../config';
import { DeadLetterRow } from './dead-letter-row';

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
		<div className={cn('flex flex-col', className)}>
			<Table aria-label={label}>
				<TableColumnsHeader
					columns={deadLettersTableColumns(showPipelineLink)}
				/>
				<TableBody>
					{items.map((job) => (
						<DeadLetterRow
							key={job.id}
							job={job}
							retryWarning={retryWarning}
							showPipelineLink={showPipelineLink}
						/>
					))}
				</TableBody>
			</Table>
			{onLoadMore ? (
				<PanelFooter>
					<LoadMoreButton
						hasMore={hasMore}
						isLoadingMore={isLoadingMore}
						isRefreshing={isRefreshing}
						onLoadMore={onLoadMore}
						loadedCount={items.length}
						retryAfterSeconds={rateLimitWait(error)}
						requestId={error?.requestId}
						size="sm"
					/>
				</PanelFooter>
			) : null}
		</div>
	);
}
