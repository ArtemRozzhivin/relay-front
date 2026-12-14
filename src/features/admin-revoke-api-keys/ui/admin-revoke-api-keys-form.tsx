'use client';

import { type JSX, useId } from 'react';
import { Controller } from 'react-hook-form';

import { RATE_LIMIT_OVER_MESSAGE, rateLimitMessage } from '@/shared/config';
import { Button, Input, Label, StatusAnnouncer, Text } from '@/shared/ui';

import { accountBody, ADMIN_REVOKE_COPY, confirmAction } from '../config';
import {
	type AdminRevokeConfirmingView,
	useAdminRevokeApiKeysForm,
} from '../model';

interface AdminRevokeApiKeysFormProps {
	view: AdminRevokeConfirmingView;
	waitSeconds: number;
	onConfirm: (phrase: string) => Promise<void>;
	onCancel: () => void;
}

function submitLabel({ sending, matched }: AdminRevokeConfirmingView): string {
	switch (sending) {
		case 'recheck':
			return ADMIN_REVOKE_COPY.checking;
		case 'revoke':
			return ADMIN_REVOKE_COPY.revoking;
		case null:
			return confirmAction(matched);
	}
}

export function AdminRevokeApiKeysForm({
	view,
	waitSeconds,
	onConfirm,
	onCancel,
}: AdminRevokeApiKeysFormProps): JSX.Element {
	const { target, recounted, sending, message } = view;
	const requiresPhrase = target.kind === 'every-account';
	const isWaiting = waitSeconds > 0;
	const isSending = sending !== null;
	const { formRef, control, errors, submitCount, onSubmit } =
		useAdminRevokeApiKeysForm({
			requiresPhrase,
			isBusy: isSending || isWaiting,
			onConfirm,
		});
	const phraseId = useId();
	const phraseErrorId = useId();

	return (
		<form
			ref={formRef}
			onSubmit={onSubmit}
			noValidate
			className="flex flex-col gap-5"
		>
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
								// Enter leaves focus in the field, so only an alert, new on each submit, is read out.
								<Text
									key={submitCount}
									id={phraseErrorId}
									role="alert"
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
					// aria-disabled, not disabled: focus stays on it while the revoke is answered.
					aria-disabled={isSending}
					onClick={onCancel}
				>
					{ADMIN_REVOKE_COPY.cancel}
				</Button>
				<Button
					type="submit"
					color="destructive"
					// Never for a wrong phrase: its press must reach validation, which says what to type.
					aria-disabled={isSending || isWaiting}
					aria-busy={isSending}
				>
					{submitLabel(view)}
				</Button>
			</div>
			<StatusAnnouncer message={isWaiting ? '' : RATE_LIMIT_OVER_MESSAGE} />
		</form>
	);
}
