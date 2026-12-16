'use client';

import { type JSX, type ReactNode, useId, useState } from 'react';
import dynamic from 'next/dynamic';
import { Plus } from 'lucide-react';

import { rateLimitMessage } from '@/shared/config';
import { cn } from '@/shared/lib';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';
import { Button, Text } from '@/shared/ui';

import { useKeyAllowance } from '../model';
import { KeyLimitHint } from './key-limit-hint';

// Loaded on first open, so react-hook-form and the form stay out of the page's first load.
const CreateApiKeyDialog = dynamic(
	() =>
		import('./create-api-key-dialog').then(
			(loaded) => loaded.CreateApiKeyDialog,
		),
	{ ssr: false },
);

interface CreateApiKeyProps {
	className?: string;
}

export function CreateApiKey({ className }: CreateApiKeyProps): JSX.Element {
	const hintId = useId();
	// Held here, not in the dialog, so a wait of up to an hour outlives closing it.
	const rateLimit = useRetryAfterCountdown();
	const [isOpen, setIsOpen] = useState(false);
	const [createdKeyId, setCreatedKeyId] = useState<string | null>(null);
	const allowance = useKeyAllowance(createdKeyId);

	const isLoading = allowance.kind === 'loading';
	const isFull = allowance.kind === 'full';
	const hint: ReactNode =
		allowance.kind === 'full' ? (
			<KeyLimitHint
				plan={allowance.plan}
				limit={allowance.limit}
				canUpgrade={allowance.canUpgrade}
			/>
		) : rateLimit.isBlocked ? (
			rateLimitMessage(rateLimit.remaining)
		) : null;

	return (
		<div className={cn('flex flex-col items-start gap-2', className)}>
			<Button
				type="button"
				onClick={() => setIsOpen(true)}
				// aria-disabled, not disabled: a closing dialog gives focus back to it, and its hint is read.
				aria-disabled={isLoading || isFull || rateLimit.isBlocked}
				aria-describedby={hint ? hintId : undefined}
			>
				<Plus aria-hidden="true" />
				New key
			</Button>
			{hint !== null || isLoading ? (
				<Text
					id={hintId}
					size="sm"
					variant="secondary"
					// The hint's two lines, held while the list and the plan load, so the hint that usually comes moves nothing.
					className={cn(isLoading && 'min-h-10')}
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
