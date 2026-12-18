'use client';

import type { JSX, ReactNode } from 'react';

import { type GetPipelinesFilters, useGetPipelines } from '@/entities/pipeline';

import { rateLimitWait } from '@/shared/api';
import { formatShownCount } from '@/shared/lib';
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

import { PIPELINES_COLUMNS, PIPELINES_COPY } from '../config';
import { PipelineRow } from './pipeline-row';

type PipelinesTableProps = {
	filters: GetPipelinesFilters;
	emptyState: ReactNode;
};

export function PipelinesTable({
	filters,
	emptyState,
}: PipelinesTableProps): JSX.Element {
	const {
		items,
		hasMore,
		loadMore,
		isLoading,
		isLoadingMore,
		isRefreshing,
		error,
		refetch,
	} = useGetPipelines(filters);

	const announcer = (
		<ResultsAnnouncer
			query={JSON.stringify(filters)}
			// An error state speaks for itself as an alert.
			message={
				isLoading
					? null
					: error && items.length === 0
						? ''
						: formatShownCount(items.length, hasMore, PIPELINES_COPY.noun)
			}
		/>
	);

	if (isLoading) {
		return (
			<>
				{announcer}
				<TableSkeleton
					columns={PIPELINES_COLUMNS}
					loadingLabel={PIPELINES_COPY.loading}
				/>
			</>
		);
	}

	if (items.length === 0) {
		return (
			<>
				{announcer}
				{error ? (
					<ErrorState
						message={error.message}
						requestId={error.requestId}
						retryAfterSeconds={rateLimitWait(error)}
						onRetry={refetch}
					/>
				) : (
					emptyState
				)}
			</>
		);
	}

	return (
		<>
			{announcer}
			<div className="flex flex-col">
				<Table aria-label={PIPELINES_COPY.tableLabel}>
					<TableColumnsHeader columns={PIPELINES_COLUMNS} />
					<TableBody>
						{items.map((pipeline) => (
							<PipelineRow key={pipeline.id} pipeline={pipeline} />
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
						loadedCount={items.length}
						retryAfterSeconds={rateLimitWait(error)}
						requestId={error?.requestId}
						size="sm"
					/>
				</PanelFooter>
			</div>
		</>
	);
}
