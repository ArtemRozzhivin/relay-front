'use client';

import { type JSX, useEffect, useRef, useState } from 'react';

import { rateLimitMessage } from '@/shared/config';
import { cn } from '@/shared/lib';
import { Button, Modal, Text } from '@/shared/ui';

import {
	capsFullMessage,
	confirmTitle,
	doneMessage,
	progressMessage,
	REDRIVE_COPY,
	stoppedMessage,
} from '../config';
import {
	type RedriveFilter,
	type RedriveOutcome,
	type RedriveView,
	useRedriveDeadLetters,
} from '../model';

type RedriveButtonProps = {
	filter: RedriveFilter;
	disabled?: boolean;
	onFinished?: (outcome: RedriveOutcome) => void;
	onRunningChange?: (running: boolean) => void;
	className?: string;
};

function statusMessage(view: RedriveView): string | null {
	switch (view.phase) {
		case 'nothing':
			return REDRIVE_COPY.nothingToRetry;
		case 'running':
			return progressMessage(view.redriven);
		case 'stopped':
			return stoppedMessage(view.redriven);
		case 'done':
			return doneMessage(view.redriven);
		case 'caps-full':
			return view.redriven > 0
				? `${doneMessage(view.redriven)} ${capsFullMessage(view.remaining)}`
				: capsFullMessage(view.remaining);
		default:
			return null;
	}
}

function actionLabel(view: RedriveView): string {
	if (view.phase === 'counting') return REDRIVE_COPY.checking;
	if (view.phase === 'running') return REDRIVE_COPY.retrying;
	return REDRIVE_COPY.retryAll;
}

export function RedriveButton({
	filter,
	disabled = false,
	onFinished,
	onRunningChange,
	className,
}: RedriveButtonProps): JSX.Element {
	const { view, waitSeconds, start, confirm, dismiss, resume } =
		useRedriveDeadLetters({ filter, onFinished });
	const onRunningChangeRef = useRef(onRunningChange);
	const isRunning = view.phase === 'running';
	// Kept after the dialog closes, so its title doesn't change while it fades out.
	const [shownRemaining, setShownRemaining] = useState(0);
	if (view.phase === 'confirming' && view.remaining !== shownRemaining) {
		setShownRemaining(view.remaining);
	}

	useEffect(() => {
		onRunningChangeRef.current = onRunningChange;
	}, [onRunningChange]);

	// The cleanup also runs on unmount, so a page never stays locked by a loop that is gone.
	useEffect(() => {
		if (!isRunning) return;
		onRunningChangeRef.current?.(true);
		return () => onRunningChangeRef.current?.(false);
	}, [isRunning]);

	const isWaiting = waitSeconds > 0;
	const isSending = view.phase === 'counting' || isRunning;
	// aria-disabled, not disabled, while busy: focus stays on it, so its dialog can give it back.
	const isBusy = isWaiting || isSending;

	// A fast answer can change the phase between the two clicks of a double click: the second
	// click is ignored, and the keys keep a phase change from reusing the button under the pointer.
	return (
		<div className={cn('flex flex-col items-start gap-2', className)}>
			{view.phase === 'stopped' ? (
				<Button
					key="resume"
					type="button"
					disabled={disabled}
					aria-disabled={isWaiting}
					onClick={(event) => {
						if (!isWaiting && event.detail <= 1) void resume();
					}}
				>
					{REDRIVE_COPY.resume}
				</Button>
			) : (
				<Button
					key="retry-all"
					type="button"
					disabled={disabled}
					aria-disabled={isBusy}
					aria-busy={isSending}
					onClick={(event) => {
						if (!isBusy && event.detail <= 1) void start();
					}}
				>
					{actionLabel(view)}
				</Button>
			)}
			<Text role="status" variant="secondary" className="empty:sr-only">
				{statusMessage(view)}
			</Text>
			{isWaiting ? (
				<Text role="timer" variant="secondary">
					{rateLimitMessage(waitSeconds)}
				</Text>
			) : null}
			<Modal
				open={view.phase === 'confirming'}
				onClose={dismiss}
				title={confirmTitle(shownRemaining)}
				align="left"
				footer={
					<>
						<Button
							type="button"
							variant="outline"
							color="secondary"
							onClick={dismiss}
						>
							{REDRIVE_COPY.back}
						</Button>
						<Button type="button" onClick={() => void confirm()}>
							{REDRIVE_COPY.startRetrying}
						</Button>
					</>
				}
			>
				<Text>{REDRIVE_COPY.confirmBody}</Text>
			</Modal>
		</div>
	);
}
