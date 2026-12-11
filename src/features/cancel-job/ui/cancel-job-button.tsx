'use client';

import type { JSX } from 'react';

import { canCancel, isStopping, type Job } from '@/entities/job';

import { useFocusRescue } from '@/shared/lib/hooks';
import { Button } from '@/shared/ui';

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

	if (stopping || isCancelling) {
		return (
			<Button
				ref={rescueFocus}
				type="button"
				variant="outline"
				color="secondary"
				disabled
				aria-busy={isCancelling}
				className={className}
			>
				{CANCEL_JOB_LABELS.stopping}
			</Button>
		);
	}

	return (
		<Button
			ref={rescueFocus}
			type="button"
			variant="outline"
			color="destructive"
			disabled={isBlocked}
			onClick={() => void cancel()}
			className={className}
		>
			{CANCEL_JOB_LABELS.cancel}
		</Button>
	);
}
