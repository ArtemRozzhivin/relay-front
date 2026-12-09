'use client';

import { type JSX, type RefObject, useLayoutEffect, useRef } from 'react';
import { CircleAlert, SearchX } from 'lucide-react';

import { rateLimitMessage } from '@/shared/config';
import { cn } from '@/shared/lib';
import { useRetryAfterWait } from '@/shared/lib/hooks';

import { Button } from '../button';
import { CopyButton } from '../copy-button';
import { Text } from '../text';

interface ErrorStateBaseProps {
	message: string;
	title?: string;
	// A page whose only content is this state needs its title as the page's H1.
	titleAs?: 'p' | 'h1' | 'h2';
	requestId?: string | null;
	className?: string;
}

type ErrorStateProps = ErrorStateBaseProps &
	(
		| {
				variant?: 'error';
				onRetry?: () => void;
				retryLabel?: string;
				retryAfterSeconds?: number | null;
		  }
		| {
				variant: 'not-found';
				onRetry?: never;
				retryLabel?: never;
				retryAfterSeconds?: never;
		  }
	);

function focusNearestAncestor(ancestors: readonly HTMLElement[]): void {
	const active = document.activeElement;
	if (active !== null && active !== document.body) return;

	const target = ancestors.find((element) => element.isConnected);
	if (target === undefined) return;
	if (!target.hasAttribute('tabindex')) {
		target.tabIndex = -1;
		// Only for this landing: left on, any click on the region's text would focus it.
		target.addEventListener('blur', () => target.removeAttribute('tabindex'), {
			once: true,
		});
	}
	target.focus({ preventScroll: true });
}

function useKeepFocusNearby(rootRef: RefObject<HTMLElement | null>): void {
	useLayoutEffect(() => {
		const root = rootRef.current;

		return () => {
			// A layout cleanup runs before React detaches the node, so focus is still inside it here.
			if (root === null || !root.contains(document.activeElement)) return;

			const ancestors: HTMLElement[] = [];
			for (
				let node = root.parentElement;
				node !== null && node !== document.body;
				node = node.parentElement
			) {
				ancestors.push(node);
			}
			queueMicrotask(() => focusNearestAncestor(ancestors));
		};
	}, [rootRef]);
}

export function ErrorState({
	message,
	title,
	titleAs = 'p',
	requestId,
	className,
	variant = 'error',
	onRetry,
	retryLabel = 'Retry',
	retryAfterSeconds,
}: ErrorStateProps): JSX.Element {
	const rootRef = useRef<HTMLDivElement>(null);
	const referenceRef = useRef<HTMLElement>(null);
	const waitLeft = useRetryAfterWait(retryAfterSeconds, requestId);
	const isWaiting = waitLeft > 0;
	const isNotFound = variant === 'not-found';
	const Icon = isNotFound ? SearchX : CircleAlert;
	useKeepFocusNearby(rootRef);

	return (
		<div
			ref={rootRef}
			data-slot="error-state"
			data-variant={variant}
			role={isNotFound ? undefined : 'alert'}
			className={cn(
				'flex flex-col items-center gap-3 px-6 py-10 text-center',
				className,
			)}
		>
			<Icon
				aria-hidden="true"
				className={cn(
					'size-8',
					isNotFound ? 'text-muted-foreground' : 'text-destructive-text',
				)}
			/>
			{title ? (
				<Text as={titleAs} size="md" className="font-medium">
					{title}
				</Text>
			) : null}
			<Text size="sm">
				{retryAfterSeconds ? (
					// Announced once when it appears, not on every tick of the countdown.
					<span aria-live="off">{rateLimitMessage(waitLeft)}</span>
				) : (
					message
				)}
			</Text>
			{requestId ? (
				<div className="flex items-center gap-1">
					<Text as="span" size="xs" variant="secondary">
						Reference:{' '}
						<code ref={referenceRef} className="font-mono">
							{requestId}
						</code>
					</Text>
					<CopyButton
						value={requestId}
						targetRef={referenceRef}
						label="Copy reference"
					/>
				</div>
			) : null}
			{!isNotFound && onRetry ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					// aria-disabled, not disabled, so keyboard focus stays on it through the wait.
					aria-disabled={isWaiting}
					onClick={() => {
						if (!isWaiting) onRetry();
					}}
					className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
				>
					{retryLabel}
				</Button>
			) : null}
		</div>
	);
}
