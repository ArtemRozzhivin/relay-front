'use client';

import type { JSX } from 'react';

import { rateLimitMessage, ROUTING_PATH } from '@/shared/config';
import { cn } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, Notice, Text, TextLink } from '@/shared/ui';

import {
	PROCESS_PRODUCTS_COPY as COPY,
	PRODUCT_ACTION_LIMITS,
	sending,
	sendingProgress,
} from '../config';
import { outcomeMessage } from '../lib';
import { hasProcessOutcome, type UseProcessProductsReturn } from '../model';

type ProcessOutcomeProps = {
	process: UseProcessProductsReturn;
	className?: string;
};

// Mount it where it stays while the outcome comes and goes: a live region that appears with its
// text already inside isn't read out.
export function ProcessAnnouncer({
	process: { progress, outcome },
}: Pick<ProcessOutcomeProps, 'process'>): JSX.Element {
	const heard =
		progress === null
			? outcome === null
				? ''
				: outcomeMessage(outcome)
			: sending(progress.action, progress.total);

	// Read when a run starts and when it ends, not on every batch; aria-live spelled out, as a
	// closing dialog aria-hides everything else but [aria-live].
	return (
		<span role="status" aria-live="polite" className="sr-only">
			{heard}
		</span>
	);
}

export function ProcessOutcome({
	process,
	className,
}: ProcessOutcomeProps): JSX.Element | null {
	const { progress, outcome, waitSeconds, dismiss } = process;
	const rescueFocus = useFocusRescue<HTMLDivElement>();

	if (!hasProcessOutcome(process)) return null;

	return (
		<div ref={rescueFocus} className={cn('flex flex-col gap-2', className)}>
			{progress === null ? null : (
				<Text variant="secondary">
					{sendingProgress(progress.sent, progress.total)}
				</Text>
			)}
			{outcome === null ? null : (
				<div className="flex items-start gap-2">
					<Notice
						tone={outcome.failure === null ? 'muted' : 'destructive'}
						className="flex-1"
					>
						{outcomeMessage(outcome)}
						{outcome.jobs > 0 ? (
							<>
								{' '}
								<TextLink
									href={`${ROUTING_PATH.JOBS}?type=${PRODUCT_ACTION_LIMITS[outcome.action].type}`}
								>
									{COPY.seeJobs}
								</TextLink>
							</>
						) : null}
					</Notice>
					<Button
						type="button"
						size="sm"
						variant="ghost"
						color="secondary"
						onClick={dismiss}
					>
						{COPY.dismiss}
					</Button>
				</div>
			)}
			{waitSeconds > 0 ? (
				<Text role="timer" aria-live="off" variant="secondary">
					{rateLimitMessage(waitSeconds)}
				</Text>
			) : null}
		</div>
	);
}
