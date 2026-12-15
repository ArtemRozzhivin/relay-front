'use client';

import { type JSX, useId, useState } from 'react';
import dynamic from 'next/dynamic';
import { Plus } from 'lucide-react';

import { countActiveKeys, useGetApiKeys } from '@/entities/api-key';

import {
	API_ERROR_CODES,
	rateLimitMessage,
	resolveErrorCopy,
} from '@/shared/config';
import { cn } from '@/shared/lib';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';
import { Button, Text } from '@/shared/ui';

// Loaded on first open, so react-hook-form and the form stay out of the page's first load.
const CreateApiKeyDialog = dynamic(
	() =>
		import('./create-api-key-dialog').then(
			(loaded) => loaded.CreateApiKeyDialog,
		),
	{ ssr: false },
);

const ACTIVE_KEY_HINT = resolveErrorCopy(API_ERROR_CODES.TOO_MANY_API_KEYS);

interface CreateApiKeyProps {
	className?: string;
}

export function CreateApiKey({ className }: CreateApiKeyProps): JSX.Element {
	const hintId = useId();
	const { apiKeys } = useGetApiKeys();
	// Held here, not in the dialog, so a wait of up to an hour outlives closing it.
	const rateLimit = useRetryAfterCountdown();
	const [isOpen, setIsOpen] = useState(false);
	const [createdKeyId, setCreatedKeyId] = useState<string | null>(null);

	// Until the refetched list shows the new key, the list still says no key is active.
	const awaitingCreatedKey =
		createdKeyId !== null && !apiKeys?.some(({ id }) => id === createdKeyId);
	const isListLoading = apiKeys === undefined;
	const holdsActiveKey =
		awaitingCreatedKey || (!isListLoading && countActiveKeys(apiKeys) > 0);
	const hint = holdsActiveKey
		? ACTIVE_KEY_HINT
		: rateLimit.isBlocked
			? rateLimitMessage(rateLimit.remaining)
			: null;

	return (
		<div className={cn('flex flex-col items-start gap-2', className)}>
			<Button
				type="button"
				onClick={() => setIsOpen(true)}
				// aria-disabled, not disabled: a closing dialog gives focus back to it, and its hint is read.
				aria-disabled={isListLoading || holdsActiveKey || rateLimit.isBlocked}
				aria-describedby={hint ? hintId : undefined}
			>
				<Plus aria-hidden="true" />
				New key
			</Button>
			{hint !== null || isListLoading ? (
				<Text
					id={hintId}
					size="sm"
					variant="secondary"
					// The hint's two lines, held while the list loads, so the hint that usually comes moves nothing.
					className={cn(isListLoading && 'min-h-10')}
				>
					{hint}
				</Text>
			) : null}
			{/* Mounted only while open: closing unmounts the dialog, and the secret in its state with it. */}
			{isOpen ? (
				<CreateApiKeyDialog
					onClose={() => setIsOpen(false)}
					onCreated={setCreatedKeyId}
					rateLimit={rateLimit}
				/>
			) : null}
		</div>
	);
}
