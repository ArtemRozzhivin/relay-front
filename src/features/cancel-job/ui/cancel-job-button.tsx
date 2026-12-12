'use client';

import type { JSX } from 'react';

import { canCancel, isStopping, type Job } from '@/entities/job';

import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, StatusAnnouncer } from '@/shared/ui';

import { CANCEL_JOB_LABELS } from '../config';
import { useCancelJobAction } from '../model';

type CancelJobButtonProps = {
	job: Job;
	className?: string;
};

export function CancelJobButton({
	job,
	className,
}: CancelJobButtonProps): JSX.Element | null {
	const {
		job: current,
		cancel,
		isCancelling,
		isBlocked,
	} = useCancelJobAction(job);
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	const stopping = isStopping(current) && !current.effectCommitted;
	if (!stopping && !canCancel(current)) return null;

	const showsStopping = stopping || isCancelling;

	// aria-disabled, not disabled: focus stays on it while it reads Stopping… or waits out a 429.
	return (
		<>
			<Button
				ref={rescueFocus}
				type="button"
				variant="outline"
				color={showsStopping ? 'secondary' : 'destructive'}
				aria-disabled={showsStopping || isBlocked}
				aria-busy={isCancelling}
				onClick={() => {
					if (!showsStopping) void cancel();
				}}
				className={className}
			>
				{showsStopping ? CANCEL_JOB_LABELS.stopping : CANCEL_JOB_LABELS.cancel}
			</Button>
			{/* Screen readers don't reliably re-read a focused button's new name, so a live region does. */}
			<StatusAnnouncer
				message={isCancelling ? CANCEL_JOB_LABELS.stopping : ''}
			/>
		</>
	);
}
