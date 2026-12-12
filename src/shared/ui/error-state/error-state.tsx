'use client';

import type { JSX } from 'react';
import { CircleAlert, SearchX } from 'lucide-react';

import { rateLimitMessage } from '@/shared/config';
import { useFocusRescue, useRetryAfterWait } from '@/shared/lib/hooks';

import { Button } from '../button';
import { CopyableReference } from '../copyable-reference';
import { StatePanel, type StatePanelSize } from '../state-panel';
import { Text } from '../text';

interface ErrorStateBaseProps {
	message: string;
	title?: string;
	// A page whose only content is this state needs its title as the page's H1.
	titleAs?: 'p' | 'h1' | 'h2';
	requestId?: string | null;
	size?: StatePanelSize;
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
	size = 'default',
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
	const isCompact = size === 'compact';

	return (
		<StatePanel
			ref={rescueFocus}
			data-slot="error-state"
			data-variant={variant}
			// compact sits in a list's rows, where an alert per failed row would drown the page.
			role={isNotFound || isCompact ? undefined : 'alert'}
			icon={isNotFound ? SearchX : CircleAlert}
			tone={isNotFound ? 'muted' : 'destructive'}
			title={title}
			titleAs={titleAs}
			size={size}
			className={className}
		>
			<Text
				size={isCompact ? 'xs' : 'sm'}
				variant={isCompact ? 'secondary' : undefined}
			>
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
					size={isCompact ? 'xs' : 'sm'}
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
