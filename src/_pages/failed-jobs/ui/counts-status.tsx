'use client';

import type { JSX } from 'react';

import { rateLimitMessage, referenceLabel } from '@/shared/config';
import { cn } from '@/shared/lib';
import type { RelayError } from '@/shared/types';
import { Button, Text } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';

type CountsStatusProps = {
	error: RelayError | null;
	isRefreshing: boolean;
	waitSeconds: number;
	disabled: boolean;
	onRefresh: () => void;
	className?: string;
};

export function CountsStatus({
	error,
	isRefreshing,
	waitSeconds,
	disabled,
	onRefresh,
	className,
}: CountsStatusProps): JSX.Element {
	const isWaiting = waitSeconds > 0;

	return (
		<div className={cn('flex flex-col gap-1', className)}>
			<div className="flex flex-wrap items-center gap-3">
				<Text variant="secondary">{FAILED_JOBS_COPY.countsNote}</Text>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={disabled || isWaiting || isRefreshing}
					aria-busy={isRefreshing}
					onClick={onRefresh}
				>
					{FAILED_JOBS_COPY.refreshCounts}
				</Button>
			</div>
			{isWaiting ? (
				<Text role="timer" variant="secondary">
					{rateLimitMessage(waitSeconds)}
				</Text>
			) : null}
			{error ? (
				<Text role="alert">
					{FAILED_JOBS_COPY.countsFailed} {error.message}
					{error.requestId ? ` ${referenceLabel(error.requestId)}` : null}
				</Text>
			) : null}
		</div>
	);
}
