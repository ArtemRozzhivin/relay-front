'use client';

import { Fragment, type JSX, type ReactNode } from 'react';

import {
	DeadLettersTable,
	DeadLettersTableSkeleton,
} from '@/widgets/dead-letters-table';

import {
	RedriveButton,
	type RedriveFilter,
	type RedriveOutcome,
} from '@/features/redrive-dead-letters';
import { ImportRetryWarning } from '@/features/retry-job';

import { isPipelineImport, type Job, useDeadLetters } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { ErrorState, PanelToolbar, ResultsAnnouncer } from '@/shared/ui';

import { failedJobsShown } from '../config';

// A list row can't tell a FAILED pipeline from one that finished with errors, so every pipeline import warns.
function importRetryWarning(job: Job): ReactNode | undefined {
	if (!isPipelineImport(job)) return undefined;
	return <ImportRetryWarning kind="pipeline-may-have-failed" />;
}

type ReasonPanelProps = {
	filter: RedriveFilter;
	toolbar: (retryAll: ReactNode) => ReactNode;
	emptyState: ReactNode;
	canRetryAll: boolean;
	onRedriveFinished: (outcome: RedriveOutcome) => void;
	onRedriveRunningChange: (running: boolean) => void;
};

export function ReasonPanel({
	filter,
	toolbar,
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
		isRefreshing,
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
		<>
			{/* The filters stay mounted across tabs; Retry all and the list start afresh on each one. */}
			<PanelToolbar className="block">
				{toolbar(
					// Stays mounted on an empty list: its run, status and wait outlive the rows it re-drove.
					<RedriveButton
						key={filter.errorCode}
						filter={filter}
						disabled={!canRetryAll || jobs.length === 0}
						onFinished={onRedriveFinished}
						onRunningChange={onRedriveRunningChange}
					/>,
				)}
			</PanelToolbar>
			<Fragment key={filter.errorCode}>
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
							error={error}
							isLoadingMore={isLoadingMore}
							isRefreshing={isRefreshing}
							onLoadMore={loadMore}
							retryWarning={importRetryWarning}
						/>
						{errorState}
					</>
				)}
			</Fragment>
		</>
	);
}
