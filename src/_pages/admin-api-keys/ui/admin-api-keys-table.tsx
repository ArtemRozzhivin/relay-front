'use client';

import type { JSX, ReactNode } from 'react';

import {
	type AdminApiKey,
	API_KEY_COLUMNS,
	ApiKeyCells,
} from '@/entities/api-key';

import { rateLimitWait } from '@/shared/api';
import type { RelayError } from '@/shared/types';
import {
	ErrorState,
	LoadMoreButton,
	PanelFooter,
	ResultsAnnouncer,
	Table,
	TableBody,
	TableCell,
	TableColumnsHeader,
	TableRow,
	TableSkeleton,
} from '@/shared/ui';

import { ADMIN_API_KEYS_COPY, apiKeysShown } from '../config';

const COLUMNS = ['Owner', ...API_KEY_COLUMNS] as const;

const SKELETON_ROWS = 3;

function AdminApiKeyRow({ apiKey }: { apiKey: AdminApiKey }): JSX.Element {
	return (
		<TableRow>
			<TableCell className="font-medium text-foreground">
				{apiKey.owner.email}
			</TableCell>
			<ApiKeyCells apiKey={apiKey} emphasizeName={false} muteTimes />
		</TableRow>
	);
}

type AdminApiKeysTableProps = {
	// The filters the list was asked for: a change of them reads out the new results.
	query: string;
	apiKeys: AdminApiKey[];
	hasMore: boolean;
	isLoading: boolean;
	isLoadingMore: boolean;
	isRefreshing: boolean;
	error: RelayError | null;
	emptyState: ReactNode;
	onLoadMore: () => void;
	onRetry: () => void;
};

export function AdminApiKeysTable({
	query,
	apiKeys,
	hasMore,
	isLoading,
	isLoadingMore,
	isRefreshing,
	error,
	emptyState,
	onLoadMore,
	onRetry,
}: AdminApiKeysTableProps): JSX.Element {
	const announcer = (
		<ResultsAnnouncer
			query={query}
			// An error state speaks for itself as an alert.
			message={
				isLoading
					? null
					: error && apiKeys.length === 0
						? ''
						: apiKeysShown(apiKeys.length, hasMore)
			}
		/>
	);

	if (isLoading) {
		return (
			<>
				{announcer}
				<TableSkeleton
					columns={COLUMNS}
					loadingLabel={ADMIN_API_KEYS_COPY.loading}
					rows={SKELETON_ROWS}
				/>
			</>
		);
	}

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={onRetry}
		/>
	) : null;

	if (apiKeys.length === 0) {
		return (
			<>
				{announcer}
				{errorState ?? emptyState}
			</>
		);
	}

	return (
		<>
			{announcer}
			<div className="flex flex-col">
				<Table
					aria-label={ADMIN_API_KEYS_COPY.tableLabel}
					scrollRegionLabel={ADMIN_API_KEYS_COPY.tableLabel}
				>
					<TableColumnsHeader columns={COLUMNS} />
					<TableBody>
						{apiKeys.map((apiKey) => (
							<AdminApiKeyRow key={apiKey.id} apiKey={apiKey} />
						))}
					</TableBody>
				</Table>
				{errorState ? (
					<div className="border-t border-border">{errorState}</div>
				) : null}
				<PanelFooter>
					<LoadMoreButton
						hasMore={hasMore}
						isLoadingMore={isLoadingMore}
						isRefreshing={isRefreshing}
						onLoadMore={onLoadMore}
						loadedCount={apiKeys.length}
						retryAfterSeconds={rateLimitWait(error)}
						requestId={error?.requestId}
						size="sm"
					/>
				</PanelFooter>
			</div>
		</>
	);
}
