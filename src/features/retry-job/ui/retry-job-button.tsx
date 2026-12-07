'use client';

import { type JSX, type ReactNode, useState } from 'react';

import { canRetry, canStartOver, type Job } from '@/entities/job';

import { cn } from '@/shared/lib';
import { Button, Modal, Text } from '@/shared/ui';

import { RETRY_JOB_LABELS, RETRY_MODE_COPY, type RetryMode } from '../config';
import { useRetryJobAction } from '../model';

type RetryJobButtonProps = {
	job: Job;
	warning?: ReactNode;
	className?: string;
};

export function RetryJobButton({
	job,
	warning,
	className,
}: RetryJobButtonProps): JSX.Element | null {
	const {
		job: current,
		retry,
		pendingMode,
		isBlocked,
	} = useRetryJobAction(job);
	// The mode outlives the open flag so the title doesn't change while the dialog closes.
	const [confirmMode, setConfirmMode] = useState<RetryMode>('resume');
	const [isConfirmOpen, setIsConfirmOpen] = useState(false);

	// The dialog belongs to this dead letter: once the job runs again, a later failure mustn't reopen it.
	if (isConfirmOpen && !canRetry(current)) setIsConfirmOpen(false);
	if (!canRetry(current)) return null;

	const disabled = pendingMode !== null || isBlocked;

	const ask = (mode: RetryMode) => {
		if (!warning) {
			void retry(mode);
			return;
		}
		setConfirmMode(mode);
		setIsConfirmOpen(true);
	};

	const confirm = () => {
		if (!isConfirmOpen) return;
		setIsConfirmOpen(false);
		void retry(confirmMode);
	};

	return (
		<div className={cn('flex flex-wrap items-center gap-2', className)}>
			<Button
				type="button"
				disabled={disabled}
				aria-busy={pendingMode === 'resume'}
				onClick={() => ask('resume')}
			>
				{pendingMode === 'resume'
					? RETRY_MODE_COPY.resume.pending
					: RETRY_MODE_COPY.resume.action}
			</Button>
			{canStartOver(current) ? (
				<Button
					type="button"
					variant="outline"
					color="secondary"
					disabled={disabled}
					aria-busy={pendingMode === 'start'}
					onClick={() => ask('start')}
				>
					{pendingMode === 'start'
						? RETRY_MODE_COPY.start.pending
						: RETRY_MODE_COPY.start.action}
				</Button>
			) : null}
			{warning ? (
				<Modal
					open={isConfirmOpen}
					onClose={() => setIsConfirmOpen(false)}
					title={RETRY_MODE_COPY[confirmMode].confirmTitle}
					align="left"
					footer={
						<>
							<Button
								type="button"
								variant="outline"
								color="secondary"
								onClick={() => setIsConfirmOpen(false)}
							>
								{RETRY_JOB_LABELS.back}
							</Button>
							<Button type="button" onClick={confirm}>
								{RETRY_MODE_COPY[confirmMode].confirm}
							</Button>
						</>
					}
				>
					{typeof warning === 'string' ? <Text>{warning}</Text> : warning}
				</Modal>
			) : null}
		</div>
	);
}
