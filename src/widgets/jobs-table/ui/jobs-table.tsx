'use client';

import type { JSX, ReactNode } from 'react';

import { type GetJobsFilters, useJobs } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { cn, formatCount } from '@/shared/lib';
import {
	ErrorState,
	LoadMoreButton,
	ResultsAnnouncer,
	Table,
	TableBody,
} from '@/shared/ui';

import { JobRow } from './job-row';
import { JobsTableHeader } from './jobs-table-header';
import { JobsTableSkeleton } from './jobs-table-skeleton';

const TABLE_LABEL = 'Jobs';

function jobsShown(count: number, hasMore: boolean): string {
	if (count === 0) return 'No jobs to show.';
	const jobs = `${formatCount(count)} ${count === 1 ? 'job' : 'jobs'} shown`;
	return hasMore ? `${jobs}, more to load.` : `${jobs}.`;
}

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
	const {
		jobs,
		hasMore,
		loadMore,
		isLoading,
		isLoadingMore,
		isRefreshing,
		error,
		refetch,
	} = useJobs(filters, { limit });

	const announcer = (
		<ResultsAnnouncer
			query={JSON.stringify(filters ?? {})}
			// An error state speaks for itself as an alert.
			message={
				isLoading
					? null
					: error && jobs.length === 0
						? ''
						: jobsShown(jobs.length, hasMore)
			}
		/>
	);

	if (isLoading) {
		return (
			<>
				{announcer}
				<JobsTableSkeleton className={className} />
			</>
		);
	}

	if (jobs.length === 0) {
		return (
			<>
				{announcer}
				{error ? (
					<ErrorState
						message={error.message}
						requestId={error.requestId}
						retryAfterSeconds={rateLimitWait(error)}
						onRetry={refetch}
						className={className}
					/>
				) : (
					<div className={className}>{emptyState}</div>
				)}
			</>
		);
	}

	return (
		<>
			{announcer}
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
						hasMore={hasMore}
						isLoadingMore={isLoadingMore}
						isRefreshing={isRefreshing}
						onLoadMore={loadMore}
						loadedCount={jobs.length}
						retryAfterSeconds={rateLimitWait(error)}
						requestId={error?.requestId}
						className="self-center"
					/>
				) : null}
			</div>
		</>
	);
}
