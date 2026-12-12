'use client';

import type { JSX } from 'react';

import { type GetJobsFilters, useJobs } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import {
	Container,
	ErrorState,
	H1,
	LoadMoreButton,
	Table,
	TableBody,
	TableColumnsHeader,
	TableSkeleton,
	Text,
} from '@/shared/ui';

import {
	IMPORT_HISTORY_COLUMNS,
	IMPORT_HISTORY_COPY,
	IMPORTS_PAGE_SIZE,
} from '../config';
import { NoImportsYet } from './import-history-empty-state';
import { ImportRow } from './import-row';

const IMPORTS: GetJobsFilters = { type: 'import.csv' };

function ImportList(): JSX.Element {
	const {
		jobs,
		hasMore,
		loadMore,
		isLoading,
		isLoadingMore,
		isRefreshing,
		error,
		refetch,
	} = useJobs(IMPORTS, { limit: IMPORTS_PAGE_SIZE });

	if (isLoading) {
		return (
			<TableSkeleton
				columns={IMPORT_HISTORY_COLUMNS}
				loadingLabel={IMPORT_HISTORY_COPY.loading}
			/>
		);
	}

	if (jobs.length === 0) {
		return error ? (
			<ErrorState
				message={error.message}
				requestId={error.requestId}
				retryAfterSeconds={rateLimitWait(error)}
				onRetry={refetch}
			/>
		) : (
			<NoImportsYet />
		);
	}

	return (
		<div className="flex flex-col gap-4">
			<Table aria-label={IMPORT_HISTORY_COPY.tableLabel}>
				<TableColumnsHeader columns={IMPORT_HISTORY_COLUMNS} />
				<TableBody>
					{jobs.map((job) => (
						<ImportRow key={job.id} job={job} />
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
		</div>
	);
}

export function ImportHistoryPage(): JSX.Element {
	return (
		<main className="py-16">
			<Container className="flex flex-col gap-6">
				<div className="flex flex-col gap-2">
					<H1>{IMPORT_HISTORY_COPY.title}</H1>
					<Text variant="secondary">{IMPORT_HISTORY_COPY.intro}</Text>
				</div>
				<ImportList />
			</Container>
		</main>
	);
}
