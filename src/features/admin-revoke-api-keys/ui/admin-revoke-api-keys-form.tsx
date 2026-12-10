'use client';

import { type JSX, useId } from 'react';
import { Controller } from 'react-hook-form';

import { rateLimitMessage } from '@/shared/config';
import { Button, Input, Label, Text } from '@/shared/ui';

import { accountBody, ADMIN_REVOKE_COPY, confirmAction } from '../config';
import { type RevokeTarget, useAdminRevokeApiKeysForm } from '../model';

interface AdminRevokeApiKeysFormProps {
	target: RevokeTarget;
	matched: number;
	recounted: boolean;
	sending: 'recheck' | 'revoke' | null;
	message: string | null;
	waitSeconds: number;
	onConfirm: (phrase: string) => Promise<void>;
	onCancel: () => void;
}

function submitLabel(
	sending: AdminRevokeApiKeysFormProps['sending'],
	matched: number,
): string {
	if (sending === 'recheck') return ADMIN_REVOKE_COPY.checking;
	if (sending === 'revoke') return ADMIN_REVOKE_COPY.revoking;
	return confirmAction(matched);
}

export function AdminRevokeApiKeysForm({
	target,
	matched,
	recounted,
	sending,
	message,
	waitSeconds,
	onConfirm,
	onCancel,
}: AdminRevokeApiKeysFormProps): JSX.Element {
	const requiresPhrase = target.kind === 'every-account';
	const { control, errors, canConfirm, onSubmit } = useAdminRevokeApiKeysForm({
		requiresPhrase,
		onConfirm,
	});
	const phraseId = useId();
	const phraseErrorId = useId();
	const isWaiting = waitSeconds > 0;
	const isSending = sending !== null;

	return (
		<form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
			<Text>
				{target.kind === 'account'
					? accountBody(target.email)
					: ADMIN_REVOKE_COPY.everyAccountBody}
			</Text>
			{recounted ? (
				// An alert is read out on insertion, and this comes just before an irreversible revoke.
				<Text role="alert" variant="secondary">
					{ADMIN_REVOKE_COPY.recounted}
				</Text>
			) : null}
			{requiresPhrase ? (
				<Controller
					name="phrase"
					control={control}
					render={({ field }) => (
						<div className="flex flex-col gap-2">
							<Label htmlFor={phraseId}>{ADMIN_REVOKE_COPY.phraseLabel}</Label>
							<Input
								{...field}
								id={phraseId}
								autoComplete="off"
								autoCapitalize="none"
								spellCheck={false}
								readOnly={isSending}
								aria-invalid={Boolean(errors.phrase)}
								aria-describedby={errors.phrase ? phraseErrorId : undefined}
							/>
							{errors.phrase ? (
								<Text
									id={phraseErrorId}
									size="sm"
									className="text-destructive-text"
								>
									{errors.phrase.message}
								</Text>
							) : null}
						</div>
					)}
				/>
			) : null}
			{message ? (
				<Text role="alert" size="sm" className="text-destructive-text">
					{message}
				</Text>
			) : null}
			{isWaiting ? (
				<Text role="timer" size="sm" variant="secondary">
					{rateLimitMessage(waitSeconds)}
				</Text>
			) : null}
			<div className="flex justify-end gap-3">
				<Button
					type="button"
					variant="outline"
					color="secondary"
					disabled={isSending}
					onClick={onCancel}
				>
					{ADMIN_REVOKE_COPY.cancel}
				</Button>
				<Button
					type="submit"
					color="destructive"
					disabled={isSending || isWaiting}
					// Not disabled: Enter or a press on a wrong phrase must reach validation and show why.
					aria-disabled={!canConfirm}
					aria-busy={isSending}
					className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
				>
					{submitLabel(sending, matched)}
				</Button>
			</div>
		</form>
	);
}
