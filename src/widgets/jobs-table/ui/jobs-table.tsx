'use client';

import type { JSX, ReactNode } from 'react';

import { type GetJobsFilters, useJobs } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { cn } from '@/shared/lib';
import { ErrorState, LoadMoreButton, Table, TableBody } from '@/shared/ui';

import { JobRow } from './job-row';
import { JobsTableHeader } from './jobs-table-header';
import { JobsTableSkeleton } from './jobs-table-skeleton';

const TABLE_LABEL = 'Jobs';

export type JobsTableProps = {
	filters?: GetJobsFilters;
	limit?: number;
	showLoadMore?: boolean;
	emptyState: ReactNode;
	className?: string;
};

export function JobsTable({
	filters,
	limit,
	showLoadMore = true,
	emptyState,
	className,
}: JobsTableProps): JSX.Element {
	const { jobs, hasMore, loadMore, isLoading, isLoadingMore, error, refetch } =
		useJobs(filters, { limit });

	if (isLoading) return <JobsTableSkeleton className={className} />;

	if (jobs.length === 0) {
		return error ? (
			<ErrorState
				message={error.message}
				requestId={error.requestId}
				retryAfterSeconds={rateLimitWait(error)}
				onRetry={refetch}
				className={className}
			/>
		) : (
			<div className={className}>{emptyState}</div>
		);
	}

	return (
		<div className={cn('flex flex-col gap-4', className)}>
			<Table aria-label={TABLE_LABEL}>
				<JobsTableHeader />
				<TableBody>
					{jobs.map((job) => (
						<JobRow key={job.id} job={job} />
					))}
				</TableBody>
			</Table>
			{error ? (
				<ErrorState
					message={error.message}
					requestId={error.requestId}
					retryAfterSeconds={rateLimitWait(error)}
					onRetry={refetch}
				/>
			) : null}
			{showLoadMore ? (
				<LoadMoreButton
					hasNextPage={hasMore}
					isFetchingNextPage={isLoadingMore}
					onLoadMore={loadMore}
					className="self-center"
				/>
			) : null}
		</div>
	);
}
