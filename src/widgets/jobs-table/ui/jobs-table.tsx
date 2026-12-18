'use client';

import type { JSX, ReactNode } from 'react';

import { type GetJobsFilters, useJobs } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { cn, formatShownCount } from '@/shared/lib';
import {
	ErrorState,
	LoadMoreButton,
	PanelFooter,
	ResultsAnnouncer,
	Table,
	TableBody,
	TableColumnsHeader,
	TableSkeleton,
} from '@/shared/ui';

import { JobRow } from './job-row';

const TABLE_LABEL = 'Jobs';

const LOADING_LABEL = 'Loading jobs…';

const JOBS_TABLE_COLUMNS = [
	'Type',
	'Status',
	'Progress',
	'Attempts',
	'Created',
	'Pipeline',
] as const;

const JOB_NOUN = { one: 'job', other: 'jobs' };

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
						: formatShownCount(jobs.length, hasMore && showLoadMore, JOB_NOUN)
			}
		/>
	);

	if (isLoading) {
		return (
			<>
				{announcer}
				<TableSkeleton
					columns={JOBS_TABLE_COLUMNS}
					loadingLabel={LOADING_LABEL}
					className={className}
				/>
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
			<div className={cn('flex flex-col', className)}>
				<Table aria-label={TABLE_LABEL}>
					<TableColumnsHeader columns={JOBS_TABLE_COLUMNS} />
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
					<PanelFooter>
						<LoadMoreButton
							hasMore={hasMore}
							isLoadingMore={isLoadingMore}
							isRefreshing={isRefreshing}
							onLoadMore={loadMore}
							loadedCount={jobs.length}
							retryAfterSeconds={rateLimitWait(error)}
							requestId={error?.requestId}
							size="sm"
						/>
					</PanelFooter>
				) : null}
			</div>
		</>
	);
}
