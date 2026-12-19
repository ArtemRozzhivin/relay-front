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
	type RedriveRateLimit,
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

type StatusText = { shown: string; heard: string };

const SILENT: StatusText = { shown: '', heard: '' };

const sentences = (...parts: string[]): string =>
	parts.filter((part) => part !== '').join(' ');

function rateLimitText(
	rateLimit: RedriveRateLimit | null,
	isWaiting: boolean,
): StatusText {
	if (rateLimit === null) return SILENT;
	const { retryAfterSeconds } = rateLimit;
	if (retryAfterSeconds === null || retryAfterSeconds <= 0) {
		return { shown: rateLimitMessage(null), heard: '' };
	}
	// The timer counts the wait down unannounced; the status reads its first value, once.
	return {
		shown: '',
		heard: isWaiting ? rateLimitMessage(retryAfterSeconds) : '',
	};
}

function statusText(view: RedriveView, isWaiting: boolean): StatusText {
	switch (view.phase) {
		// Screen readers don't reliably re-read a focused button's new name, so the status does.
		case 'counting':
			return { shown: '', heard: REDRIVE_COPY.checking };
		case 'nothing':
			return { shown: REDRIVE_COPY.nothingToRetry, heard: '' };
		case 'limited':
			return rateLimitText(view.rateLimit, isWaiting);
		case 'running':
			return { shown: '', heard: REDRIVE_COPY.retrying };
		case 'stopped': {
			const reason = rateLimitText(view.rateLimit, isWaiting);
			return {
				shown: sentences(stoppedMessage(view.redriven), reason.shown),
				heard: reason.heard,
			};
		}
		case 'done':
			return { shown: doneMessage(view.redriven), heard: '' };
		case 'caps-full':
			return {
				shown: sentences(
					view.redriven > 0 ? doneMessage(view.redriven) : '',
					capsFullMessage(view.remaining),
				),
				heard: '',
			};
		default:
			return SILENT;
	}
}

function actionLabel(view: RedriveView): string {
	if (view.phase === 'counting') return REDRIVE_COPY.checking;
	if (view.phase === 'running') return REDRIVE_COPY.retrying;
	if (view.phase === 'stopped') return REDRIVE_COPY.resume;
	return REDRIVE_COPY.retryAll;
}

export function RedriveButton({
	filter,
	disabled = false,
	onFinished,
	onRunningChange,
	className,
}: RedriveButtonProps): JSX.Element {
	const {
		view,
		isSending,
		isRunning,
		waitSeconds,
		start,
		confirm,
		dismiss,
		resume,
	} = useRedriveDeadLetters({ filter, onFinished });
	const onRunningChangeRef = useRef(onRunningChange);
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
	const isUnavailable = disabled || isWaiting || isSending;
	const status = statusText(view, isWaiting);

	// One element for Retry all and Resume, aria-disabled rather than disabled: it keeps focus
	// through every phase, and a run that empties the list doesn't drop it to the body.
	return (
		<div
			className={cn(
				'flex flex-wrap items-center justify-end gap-x-3 gap-y-1',
				className,
			)}
		>
			<div className="flex flex-col items-end gap-0.5 text-right">
				{/* aria-live spelled out: a closing dialog still aria-hides everything else but [aria-live]. */}
				<Text
					role="status"
					aria-live="polite"
					variant="secondary"
					className={cn(status.shown === '' && 'sr-only')}
				>
					{status.shown}
					{status.heard === '' ? null : (
						<span className="sr-only"> {status.heard}</span>
					)}
				</Text>
				{/* Outside the status: a run is read out when it starts and ends, not on every call. */}
				{view.phase === 'running' ? (
					<Text variant="secondary">{progressMessage(view.redriven)}</Text>
				) : null}
				{isWaiting ? (
					<Text role="timer" aria-live="off" variant="secondary">
						{rateLimitMessage(waitSeconds)}
					</Text>
				) : null}
			</div>
			<Button
				type="button"
				aria-disabled={isUnavailable}
				aria-busy={isSending}
				onClick={(event) => {
					// A fast answer can change the phase between the two clicks of a double click.
					if (isUnavailable || event.detail > 1) return;
					void (view.phase === 'stopped' ? resume() : start());
				}}
			>
				{actionLabel(view)}
			</Button>
			<Modal
				open={view.phase === 'confirming'}
				onClose={dismiss}
				title={confirmTitle(shownRemaining)}
				description={REDRIVE_COPY.confirmBody}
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
			/>
		</div>
	);
}
