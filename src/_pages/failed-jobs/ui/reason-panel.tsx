'use client';

import type { JSX, ReactNode } from 'react';

import {
	DeadLettersTable,
	DeadLettersTableSkeleton,
} from '@/widgets/dead-letters-table';

import {
	RedriveButton,
	type RedriveFilter,
	type RedriveOutcome,
} from '@/features/redrive-dead-letters';

import { useDeadLetters } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { ErrorState, ResultsAnnouncer } from '@/shared/ui';

import { failedJobsShown } from '../config';
import { importRetryWarning } from './import-retry-warning';

type ReasonPanelProps = {
	filter: RedriveFilter;
	emptyState: ReactNode;
	canRetryAll: boolean;
	onRedriveFinished: (outcome: RedriveOutcome) => void;
	onRedriveRunningChange: (running: boolean) => void;
};

export function ReasonPanel({
	filter,
	emptyState,
	canRetryAll,
	onRedriveFinished,
	onRedriveRunningChange,
}: ReasonPanelProps): JSX.Element {
	const {
		jobs,
		hasMore,
		loadMore,
		isLoading,
		isLoadingMore,
		isFetching,
		error,
		refetch,
	} = useDeadLetters(filter);

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={refetch}
		/>
	) : null;

	return (
		<div className="flex flex-col gap-4">
			<ResultsAnnouncer
				query={JSON.stringify(filter)}
				// An error state speaks for itself as an alert.
				message={
					isLoading
						? null
						: jobs.length === 0 && errorState
							? ''
							: failedJobsShown(jobs.length, hasMore)
				}
			/>
			{/* Stays mounted on an empty list: its run, status and wait outlive the rows it re-drove. */}
			<RedriveButton
				filter={filter}
				disabled={!canRetryAll || jobs.length === 0}
				onFinished={onRedriveFinished}
				onRunningChange={onRedriveRunningChange}
			/>
			{isLoading ? (
				<DeadLettersTableSkeleton />
			) : jobs.length === 0 && errorState ? (
				errorState
			) : (
				<>
					<DeadLettersTable
						items={jobs}
						emptyState={emptyState}
						hasMore={hasMore}
						// RTK drops a next-page request while the list is being asked again, as it is all through Retry all.
						isLoadingMore={isLoadingMore || isFetching}
						onLoadMore={loadMore}
						retryWarning={importRetryWarning}
					/>
					{errorState}
				</>
			)}
		</div>
	);
}
