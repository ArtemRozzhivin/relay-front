'use client';

import { type JSX, type ReactNode, useState } from 'react';

import { canRetry, canStartOver, type Job } from '@/entities/job';

import { cn } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, Modal, StatusAnnouncer } from '@/shared/ui';

import { RETRY_JOB_LABELS, RETRY_MODE_COPY, type RetryMode } from '../config';
import { useRetryJobAction } from '../model';

type RetryJobButtonProps = {
	job: Job;
	// The dialog's description, read out with its title: text and inline elements only.
	warning?: ReactNode;
	// Read after the button's label ("Retry the Import job…") where many rows each have one.
	context?: string;
	// A list row's actions step back to outline, so the rows read before their buttons.
	variant?: 'full' | 'compact';
	className?: string;
};

export function RetryJobButton({
	job,
	warning,
	context,
	variant = 'full',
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
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	// The dialog belongs to this dead letter: once the job runs again, a later failure mustn't reopen it.
	if (isConfirmOpen && !canRetry(current)) setIsConfirmOpen(false);
	if (!canRetry(current)) return null;

	// aria-disabled, not disabled: focus stays on it, so a confirm dialog can give it back.
	const isUnavailable = pendingMode !== null || isBlocked;
	const isCompact = variant === 'compact';
	const contextText = context ? (
		<span className="sr-only"> {context}</span>
	) : null;

	const ask = (mode: RetryMode) => {
		if (isUnavailable) return;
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
				ref={rescueFocus}
				type="button"
				variant={isCompact ? 'outline' : 'solid'}
				size={isCompact ? 'sm' : 'default'}
				aria-disabled={isUnavailable}
				aria-busy={pendingMode === 'resume'}
				onClick={() => ask('resume')}
			>
				{pendingMode === 'resume'
					? RETRY_MODE_COPY.resume.pending
					: RETRY_MODE_COPY.resume.action}
				{contextText}
			</Button>
			{canStartOver(current) ? (
				<Button
					ref={rescueFocus}
					type="button"
					variant="outline"
					color="secondary"
					size={isCompact ? 'sm' : 'default'}
					aria-disabled={isUnavailable}
					aria-busy={pendingMode === 'start'}
					onClick={() => ask('start')}
				>
					{pendingMode === 'start'
						? RETRY_MODE_COPY.start.pending
						: RETRY_MODE_COPY.start.action}
					{contextText}
				</Button>
			) : null}
			{/* Screen readers don't reliably re-read a focused button's new name, so a live region does. */}
			<StatusAnnouncer
				message={pendingMode ? RETRY_MODE_COPY[pendingMode].pending : ''}
			/>
			{warning ? (
				<Modal
					open={isConfirmOpen}
					onClose={() => setIsConfirmOpen(false)}
					title={RETRY_MODE_COPY[confirmMode].confirmTitle}
					description={warning}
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
				/>
			) : null}
		</div>
	);
}
