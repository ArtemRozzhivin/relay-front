'use client';

import { type JSX, useState } from 'react';
import { RefreshCw } from 'lucide-react';

import {
	RATE_LIMIT_OVER_MESSAGE,
	rateLimitMessage,
	referenceLabel,
} from '@/shared/config';
import { cn } from '@/shared/lib';
import type { RelayError } from '@/shared/types';
import { Button, StatusAnnouncer, Text } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';

type CountsStatusProps = {
	isRefreshing: boolean;
	waitSeconds: number;
	disabled: boolean;
	onRefresh: () => void;
	className?: string;
};

export function CountsStatus({
	isRefreshing,
	waitSeconds,
	disabled,
	onRefresh,
	className,
}: CountsStatusProps): JSX.Element {
	const isWaiting = waitSeconds > 0;
	const isBlocked = disabled || isWaiting || isRefreshing;
	const [wasWaiting, setWasWaiting] = useState(isWaiting);
	const [waitNews, setWaitNews] = useState('');

	// Read out as the wait starts and as it ends; the countdown's ticks stay silent.
	if (isWaiting !== wasWaiting) {
		setWasWaiting(isWaiting);
		setWaitNews(
			isWaiting ? rateLimitMessage(waitSeconds) : RATE_LIMIT_OVER_MESSAGE,
		);
	}

	return (
		<div
			className={cn(
				'flex flex-wrap items-center justify-end gap-x-3 gap-y-1',
				className,
			)}
		>
			{isWaiting ? (
				<Text role="timer" aria-live="off" size="xs" variant="secondary">
					{rateLimitMessage(waitSeconds)}
				</Text>
			) : null}
			<Text size="xs" variant="secondary">
				{FAILED_JOBS_COPY.countsNote}
			</Text>
			{/* aria-disabled, not disabled: focus stays on it while the counts come or a wait runs. */}
			<Button
				type="button"
				variant="ghost"
				size="sm"
				aria-disabled={isBlocked}
				aria-busy={isRefreshing}
				onClick={() => {
					if (!isBlocked) onRefresh();
				}}
			>
				<RefreshCw
					aria-hidden="true"
					data-icon="inline-start"
					className={cn(isRefreshing && 'motion-safe:animate-spin')}
				/>
				{FAILED_JOBS_COPY.refreshCounts}
			</Button>
			<StatusAnnouncer message={waitNews} />
		</div>
	);
}

type CountsErrorProps = {
	error: RelayError;
	className?: string;
};

export function CountsError({
	error,
	className,
}: CountsErrorProps): JSX.Element {
	return (
		<Text role="alert" className={className}>
			{FAILED_JOBS_COPY.countsFailed} {error.message}
			{error.requestId ? ` ${referenceLabel(error.requestId)}` : null}
		</Text>
	);
}
