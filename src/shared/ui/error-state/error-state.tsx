'use client';

import { type JSX, useRef } from 'react';
import { CircleAlert, SearchX } from 'lucide-react';

import { cn } from '@/shared/lib';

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
		  }
		| {
				variant: 'not-found';
				onRetry?: never;
				retryLabel?: never;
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
}: ErrorStateProps): JSX.Element {
	const referenceRef = useRef<HTMLElement>(null);
	const isNotFound = variant === 'not-found';
	const Icon = isNotFound ? SearchX : CircleAlert;

	return (
		<div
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
			<Text size="sm">{message}</Text>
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
				<Button type="button" variant="outline" size="sm" onClick={onRetry}>
					{retryLabel}
				</Button>
			) : null}
		</div>
	);
}
