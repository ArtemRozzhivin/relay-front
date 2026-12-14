'use client';

import type { JSX } from 'react';
import { KeyRound } from 'lucide-react';

import { RevokeApiKey } from '@/features/revoke-api-key';

import {
	type ApiKey,
	ApiKeyLastUsed,
	ApiKeyPrefix,
	ApiKeyScopes,
	ApiKeyStatusBadge,
	hasActiveKey,
	useGetApiKeys,
} from '@/entities/api-key';

import { rateLimitWait } from '@/shared/api';
import { formatDate } from '@/shared/lib';
import {
	EmptyState,
	ErrorState,
	LoadingAnnouncer,
	Skeleton,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Text,
} from '@/shared/ui';

const COLUMNS = [
	'Name',
	'Key',
	'Scopes',
	'Created',
	'Last used',
	'Status',
] as const;

const SKELETON_ROWS = 2;

function ApiKeysTableHeader(): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{COLUMNS.map((column) => (
					<TableHead key={column}>{column}</TableHead>
				))}
				<TableHead>
					<span className="sr-only">Actions</span>
				</TableHead>
			</TableRow>
		</TableHeader>
	);
}

function ApiKeysListSkeleton(): JSX.Element {
	return (
		<div>
			<LoadingAnnouncer label="Loading API keys…" />
			<Table aria-hidden="true">
				<ApiKeysTableHeader />
				<TableBody>
					{Array.from({ length: SKELETON_ROWS }, (_, row) => (
						<TableRow key={row}>
							{[...COLUMNS, 'Actions'].map((column) => (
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

function ApiKeyRow({ apiKey }: { apiKey: ApiKey }): JSX.Element {
	return (
		<TableRow>
			<TableCell className="max-w-64 min-w-40 font-medium whitespace-normal wrap-break-word">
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
				<ApiKeyStatusBadge revokedAt={apiKey.revokedAt} />
			</TableCell>
			<TableCell className="text-right">
				<RevokeApiKey apiKey={apiKey} />
			</TableCell>
		</TableRow>
	);
}

export function ApiKeysList(): JSX.Element {
	const { apiKeys, isLoading, error, refetch } = useGetApiKeys();

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={refetch}
		/>
	) : null;

	if (apiKeys === undefined) {
		return isLoading || !errorState ? <ApiKeysListSkeleton /> : errorState;
	}

	return (
		<div className="flex flex-col gap-4">
			{apiKeys.length === 0 ? (
				<EmptyState
					icon={KeyRound}
					title="No API keys yet"
					description="Create a key with “New key” to let your own scripts call Relay."
				/>
			) : (
				<Table
					aria-label="API keys"
					// Only while no row holds a Revoke: the table's own tab stop would take focus meant for it.
					scrollRegionLabel={hasActiveKey(apiKeys) ? undefined : 'API keys'}
				>
					<ApiKeysTableHeader />
					<TableBody>
						{apiKeys.map((apiKey) => (
							<ApiKeyRow key={apiKey.id} apiKey={apiKey} />
						))}
					</TableBody>
				</Table>
			)}
			{errorState}
		</div>
	);
}
