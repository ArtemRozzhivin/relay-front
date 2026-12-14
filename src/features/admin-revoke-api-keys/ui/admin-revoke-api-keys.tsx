'use client';

import { type JSX, useState } from 'react';

import { rateLimitMessage } from '@/shared/config';
import { cn } from '@/shared/lib';
import { Button, Modal, Text } from '@/shared/ui';

import {
	ADMIN_REVOKE_COPY,
	confirmTitle,
	doneMessage,
	nothingToRevoke,
	outcomeUnknownFor,
	revokeAccountLabel,
} from '../config';
import {
	type AdminRevokeConfirmingView,
	type AdminRevokeView,
	type RevokeTarget,
	useAdminRevokeApiKeys,
} from '../model';
import { AdminRevokeApiKeysForm } from './admin-revoke-api-keys-form';

interface AdminRevokeApiKeysProps {
	target: RevokeTarget;
	className?: string;
}

function triggerLabel(target: RevokeTarget): string {
	return target.kind === 'account'
		? revokeAccountLabel(target.email)
		: ADMIN_REVOKE_COPY.revokeEveryAccount;
}

function statusMessage(view: AdminRevokeView): string | null {
	switch (view.phase) {
		case 'nothing':
			return nothingToRevoke(view.target);
		case 'done':
			return doneMessage(view.target, view.revoked, view.counted);
		case 'unknown':
			return outcomeUnknownFor(view.target);
		default:
			return null;
	}
}

export function AdminRevokeApiKeys({
	target,
	className,
}: AdminRevokeApiKeysProps): JSX.Element {
	const { view, waitSeconds, start, confirm, dismiss } = useAdminRevokeApiKeys({
		target,
	});
	const isOpen = view.phase === 'confirming';
	// Kept after the dialog closes, so its title and body don't change while it fades out.
	const [shown, setShown] = useState<AdminRevokeConfirmingView | null>(null);
	if (view.phase === 'confirming' && view !== shown) {
		setShown(view);
	}
	// A reopen during that fade-out reuses the mounted form: a new key per opening empties its phrase.
	const [opening, setOpening] = useState({ count: 0, isOpen: false });
	if (opening.isOpen !== isOpen) {
		setOpening({ count: opening.count + (isOpen ? 1 : 0), isOpen });
	}
	const isChecking = view.phase === 'checking';
	const isWaiting = waitSeconds > 0;
	const isUnavailable = isChecking || isWaiting;

	return (
		<div className={cn('flex flex-col items-start gap-2', className)}>
			<Button
				type="button"
				variant="outline"
				color="destructive"
				// aria-disabled, not disabled: focus stays on it, so the dialog it opens can give it back.
				aria-disabled={isUnavailable}
				aria-busy={isChecking}
				onClick={(event) => {
					// A fast dry run can answer between the two clicks of a double click.
					if (!isUnavailable && event.detail <= 1) void start();
				}}
			>
				{isChecking ? ADMIN_REVOKE_COPY.checking : triggerLabel(target)}
			</Button>
			{/* aria-live spelled out: a closing dialog still aria-hides everything else but [aria-live]. */}
			<Text
				role="status"
				aria-live="polite"
				variant="secondary"
				className={cn(
					'empty:sr-only',
					view.phase === 'unknown' && 'text-destructive-text',
				)}
			>
				{statusMessage(view)}
			</Text>
			{view.phase === 'refused' ? (
				<Text role="alert" size="sm" className="text-destructive-text">
					{view.message}
				</Text>
			) : null}
			{isWaiting && !isOpen ? (
				<Text role="timer" variant="secondary">
					{rateLimitMessage(waitSeconds)}
				</Text>
			) : null}
			<Modal
				open={isOpen}
				onClose={dismiss}
				title={confirmTitle(shown?.matched ?? 0)}
				align="left"
				dismissOnOutsideClick={false}
			>
				{shown ? (
					<AdminRevokeApiKeysForm
						key={opening.count}
						view={shown}
						waitSeconds={waitSeconds}
						onConfirm={confirm}
						onCancel={dismiss}
					/>
				) : null}
			</Modal>
		</div>
	);
}
