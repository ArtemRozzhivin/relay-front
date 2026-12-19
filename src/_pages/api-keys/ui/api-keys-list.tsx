'use client';

import type { JSX } from 'react';
import { KeyRound } from 'lucide-react';

import { RevokeApiKey } from '@/features/revoke-api-key';

import {
	API_KEY_COLUMNS,
	type ApiKey,
	ApiKeyCells,
	isApiKeyRevoked,
	useGetApiKeys,
} from '@/entities/api-key';

import { rateLimitWait } from '@/shared/api';
import {
	EmptyState,
	ErrorState,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	TableSkeleton,
} from '@/shared/ui';

const SKELETON_ROWS = 2;

function ApiKeysTableHeader(): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{API_KEY_COLUMNS.map((column) => (
					<TableHead key={column}>{column}</TableHead>
				))}
				<TableHead>
					<span className="sr-only">Actions</span>
				</TableHead>
			</TableRow>
		</TableHeader>
	);
}

function ApiKeyRow({ apiKey }: { apiKey: ApiKey }): JSX.Element {
	return (
		<TableRow>
			<ApiKeyCells apiKey={apiKey} offersUpgrade />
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
		return isLoading || !errorState ? (
			<TableSkeleton
				columns={API_KEY_COLUMNS}
				loadingLabel="Loading API keys…"
				rows={SKELETON_ROWS}
			/>
		) : (
			errorState
		);
	}

	return (
		<>
			{apiKeys.length === 0 ? (
				<EmptyState
					icon={KeyRound}
					title="No API keys yet"
					description="A key lets a script, such as your store’s sync, work with your catalogue. Create your first one with New key."
				/>
			) : (
				<Table
					aria-label="API keys"
					// Only while no row holds a Revoke: the table's own tab stop would take focus meant for it.
					scrollRegionLabel={
						apiKeys.every(isApiKeyRevoked) ? 'API keys' : undefined
					}
				>
					<ApiKeysTableHeader />
					<TableBody>
						{apiKeys.map((apiKey) => (
							<ApiKeyRow key={apiKey.id} apiKey={apiKey} />
						))}
					</TableBody>
				</Table>
			)}
			{errorState ? (
				<div className="border-t border-border">{errorState}</div>
			) : null}
		</>
	);
}
