'use client';

import type { JSX } from 'react';
import { CircleAlert, SearchX } from 'lucide-react';

import { rateLimitMessage } from '@/shared/config';
import { useFocusRescue, useRetryAfterWait } from '@/shared/lib/hooks';

import { Button } from '../button';
import { CopyableReference } from '../copyable-reference';
import { StatePanel } from '../state-panel';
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
	// Retry, or data that arrives, replaces it: focus stays in the region where the content comes.
	const rescueFocus = useFocusRescue<HTMLDivElement>('region');
	const waitLeft = useRetryAfterWait(retryAfterSeconds, requestId);
	const isWaiting = waitLeft > 0;
	const isNotFound = variant === 'not-found';

	return (
		<StatePanel
			ref={rescueFocus}
			data-slot="error-state"
			data-variant={variant}
			role={isNotFound ? undefined : 'alert'}
			icon={isNotFound ? SearchX : CircleAlert}
			tone={isNotFound ? 'muted' : 'destructive'}
			title={title}
			titleAs={titleAs}
			className={className}
		>
			<Text size="sm">
				{retryAfterSeconds ? (
					// Announced once when it appears, not on every tick of the countdown.
					<span aria-live="off">{rateLimitMessage(waitLeft)}</span>
				) : (
					message
				)}
			</Text>
			{requestId ? (
				<Text as="div" size="xs" variant="secondary">
					<CopyableReference value={requestId} withPrefix />
				</Text>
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
				>
					{retryLabel}
				</Button>
			) : null}
		</StatePanel>
	);
}
