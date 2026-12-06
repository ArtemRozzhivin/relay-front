'use client';

import { type JSX, useRef } from 'react';
import { CircleAlert, SearchX } from 'lucide-react';

import { cn } from '@/shared/lib';

import { Button } from '../button';
import { CopyButton } from '../copy-button';
import { Text } from '../text';

interface ErrorStateBaseProps {
	/** The copy to show, already resolved from the error (C3 copy map). */
	message: string;
	/** An optional heading above the message, e.g. "Couldn't load jobs". */
	title?: string;
	/**
	 * The API's `requestId`, shown as "Reference: {requestId}" with a copy
	 * button so the user can quote it. Pass it for anything unexpected.
	 */
	requestId?: string | null;
	className?: string;
}

type ErrorStateProps = ErrorStateBaseProps &
	(
		| {
				variant?: 'error';
				/** Shows a Retry button that calls this. */
				onRetry?: () => void;
				retryLabel?: string;
		  }
		| {
				/** Something that doesn't exist, or isn't the viewer's: retrying can't help. */
				variant: 'not-found';
				onRetry?: never;
				retryLabel?: never;
		  }
	);

/**
 * The in-page state for a failed query (T0-07: query errors show inline, not
 * as a toast).
 *
 * The `error` variant is an `alert`, so it is announced when it replaces the
 * content; it offers Retry when `onRetry` is given. The `not-found` variant is
 * plain content with no Retry. Either shows the reference line when
 * `requestId` is set. It takes plain data only: callers resolve the message and
 * reference from the error themselves.
 */
export function ErrorState({
	message,
	title,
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
				<Text size="md" className="font-medium">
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
