'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { Upload } from 'lucide-react';

import { type GetJobsFilters, useJobs } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import {
	Button,
	ErrorState,
	LoadMoreButton,
	PageShell,
	Panel,
	PanelFooter,
	Table,
	TableBody,
	TableColumnsHeader,
	TableSkeleton,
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
		<div className="flex flex-col">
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
		</div>
	);
}

export function ImportHistoryPage(): JSX.Element {
	return (
		<PageShell
			title={IMPORT_HISTORY_COPY.title}
			description={IMPORT_HISTORY_COPY.intro}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						<Upload aria-hidden="true" />
						{IMPORT_HISTORY_COPY.newImport}
					</Link>
				</Button>
			}
		>
			<Panel>
				<ImportList />
			</Panel>
		</PageShell>
	);
}
