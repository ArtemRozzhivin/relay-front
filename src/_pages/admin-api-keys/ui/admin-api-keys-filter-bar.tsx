'use client';

import { type JSX, useId, useState } from 'react';

import type { AdminApiKeyStatus } from '@/entities/api-key';

import { cn, emailSchema } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';
import {
	Button,
	Input,
	Label,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
	Text,
} from '@/shared/ui';

import {
	ADMIN_API_KEY_STATUS_LABELS,
	ADMIN_API_KEY_STATUSES,
	ADMIN_API_KEYS_COPY,
} from '../config';

// Radix Select refuses an empty item value, so "no filter" needs a value of its own.
const ANY = 'any';

type AdminApiKeysFilterBarProps = {
	emailInput: string;
	isEmailInvalid: boolean;
	status: AdminApiKeyStatus | undefined;
	canClear: boolean;
	disabled?: boolean;
	onEmailChange: (email: string | null) => void;
	onStatusChange: (status: AdminApiKeyStatus | null) => void;
	onClearFilters: () => void;
	className?: string;
};

function emailError(value: string): string | null {
	if (value.trim() === '') return null;
	const parsed = emailSchema.safeParse(value);
	return parsed.success ? null : (parsed.error.issues[0]?.message ?? null);
}

export function AdminApiKeysFilterBar({
	emailInput,
	isEmailInvalid,
	status,
	canClear,
	disabled = false,
	onEmailChange,
	onStatusChange,
	onClearFilters,
	className,
}: AdminApiKeysFilterBarProps): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();
	const emailId = useId();
	const emailHintId = useId();
	const emailErrorId = useId();
	const statusId = useId();
	const [draft, setDraft] = useState(emailInput);
	const [error, setError] = useState<string | null>(() =>
		isEmailInvalid ? emailError(emailInput) : null,
	);
	// Synced during render, not by remounting, so the field keeps focus after Filter.
	const [shownInput, setShownInput] = useState(emailInput);
	if (emailInput !== shownInput) {
		setShownInput(emailInput);
		setDraft(emailInput);
		setError(isEmailInvalid ? emailError(emailInput) : null);
	}

	const applyEmail = (): void => {
		const problem = emailError(draft);
		setError(problem);
		if (problem !== null) return;

		const parsed = emailSchema.safeParse(draft);
		onEmailChange(parsed.success ? parsed.data : null);
	};

	return (
		<div
			role="group"
			aria-label={ADMIN_API_KEYS_COPY.filters}
			className={cn('flex flex-col gap-2', className)}
		>
			<div className="flex flex-wrap items-end gap-4">
				<form
					role="search"
					noValidate
					onSubmit={(event) => {
						event.preventDefault();
						applyEmail();
					}}
					className="flex w-full items-end gap-2 sm:w-auto"
				>
					<div className="flex min-w-0 flex-1 flex-col gap-2">
						<Label htmlFor={emailId}>{ADMIN_API_KEYS_COPY.email}</Label>
						<Input
							id={emailId}
							type="email"
							inputMode="email"
							autoComplete="off"
							value={draft}
							disabled={disabled}
							onChange={(event) => setDraft(event.target.value)}
							aria-invalid={error !== null || undefined}
							aria-describedby={
								error === null ? emailHintId : `${emailHintId} ${emailErrorId}`
							}
							className="sm:min-w-64"
						/>
					</div>
					<Button type="submit" variant="outline" disabled={disabled}>
						{ADMIN_API_KEYS_COPY.applyEmail}
					</Button>
				</form>
				<div className="flex flex-col gap-2">
					<Label htmlFor={statusId}>{ADMIN_API_KEYS_COPY.status}</Label>
					<Select
						value={status ?? ANY}
						disabled={disabled}
						onValueChange={(picked) => {
							onStatusChange(
								ADMIN_API_KEY_STATUSES.find((known) => known === picked) ??
									null,
							);
						}}
					>
						<SelectTrigger id={statusId} className="min-w-44">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={ANY}>
								{ADMIN_API_KEYS_COPY.anyStatus}
							</SelectItem>
							{ADMIN_API_KEY_STATUSES.map((known) => (
								<SelectItem key={known} value={known}>
									{ADMIN_API_KEY_STATUS_LABELS[known]}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				{canClear ? (
					<Button
						ref={rescueFocus}
						type="button"
						variant="outline"
						disabled={disabled}
						onClick={onClearFilters}
					>
						{ADMIN_API_KEYS_COPY.clearFilters}
					</Button>
				) : null}
			</div>
			<Text id={emailHintId} size="sm" variant="secondary">
				{ADMIN_API_KEYS_COPY.emailHint}
			</Text>
			{error !== null ? (
				<Text
					id={emailErrorId}
					role="alert"
					size="sm"
					className="text-destructive-text"
				>
					{error}
				</Text>
			) : null}
		</div>
	);
}
