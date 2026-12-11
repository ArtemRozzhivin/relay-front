'use client';

import type { JSX, ReactNode } from 'react';

import {
	type AdminApiKey,
	ApiKeyLastUsed,
	ApiKeyPrefix,
	ApiKeyScopes,
	ApiKeyStatus,
} from '@/entities/api-key';

import { rateLimitWait } from '@/shared/api';
import { formatDate } from '@/shared/lib';
import type { RelayError } from '@/shared/types';
import {
	ErrorState,
	LoadMoreButton,
	ResultsAnnouncer,
	Skeleton,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Text,
} from '@/shared/ui';

import { ADMIN_API_KEYS_COPY, apiKeysShown } from '../config';

const COLUMNS = [
	'Owner',
	'Name',
	'Key',
	'Scopes',
	'Created',
	'Last used',
	'Status',
] as const;

const SKELETON_ROWS = 3;

function AdminApiKeysTableHeader(): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{COLUMNS.map((column) => (
					<TableHead key={column}>{column}</TableHead>
				))}
			</TableRow>
		</TableHeader>
	);
}

function AdminApiKeysTableSkeleton(): JSX.Element {
	return (
		<div aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{ADMIN_API_KEYS_COPY.loading}
			</Text>
			<Table aria-hidden="true">
				<AdminApiKeysTableHeader />
				<TableBody>
					{Array.from({ length: SKELETON_ROWS }, (_, row) => (
						<TableRow key={row}>
							{COLUMNS.map((column) => (
								<TableCell key={column}>
									<Skeleton className="h-4 w-full min-w-16" />
								</TableCell>
							))}
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

function AdminApiKeyRow({ apiKey }: { apiKey: AdminApiKey }): JSX.Element {
	return (
		<TableRow>
			<TableCell className="font-medium">{apiKey.owner.email}</TableCell>
			<TableCell className="max-w-64 min-w-40 whitespace-normal wrap-break-word">
				{apiKey.name}
			</TableCell>
			<TableCell>
				<ApiKeyPrefix prefix={apiKey.prefix} />
			</TableCell>
			<TableCell>
				<ApiKeyScopes scopes={apiKey.scopes} />
			</TableCell>
			<TableCell>
				<Text as="span">
					<time dateTime={apiKey.createdAt}>
						{formatDate(apiKey.createdAt)}
					</time>
				</Text>
			</TableCell>
			<TableCell>
				<ApiKeyLastUsed lastUsedAt={apiKey.lastUsedAt} />
			</TableCell>
			<TableCell>
				<ApiKeyStatus revokedAt={apiKey.revokedAt} />
			</TableCell>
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
				<AdminApiKeysTableSkeleton />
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
			<div className="flex flex-col gap-4">
				<Table
					aria-label={ADMIN_API_KEYS_COPY.tableLabel}
					scrollRegionLabel={ADMIN_API_KEYS_COPY.tableLabel}
				>
					<AdminApiKeysTableHeader />
					<TableBody>
						{apiKeys.map((apiKey) => (
							<AdminApiKeyRow key={apiKey.id} apiKey={apiKey} />
						))}
					</TableBody>
				</Table>
				{errorState}
				<LoadMoreButton
					hasMore={hasMore}
					isLoadingMore={isLoadingMore}
					isRefreshing={isRefreshing}
					onLoadMore={onLoadMore}
					loadedCount={apiKeys.length}
					retryAfterSeconds={rateLimitWait(error)}
					requestId={error?.requestId}
					className="self-center"
				/>
			</div>
		</>
	);
}
