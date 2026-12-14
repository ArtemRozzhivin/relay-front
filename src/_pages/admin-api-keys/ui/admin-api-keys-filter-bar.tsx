'use client';

import { type JSX, useId, useState } from 'react';

import type { AdminApiKeyStatus } from '@/entities/api-key';

import {
	Button,
	ClearFiltersButton,
	FilterSelect,
	Input,
	Label,
	Text,
} from '@/shared/ui';

import {
	ADMIN_API_KEY_STATUS_LABELS,
	ADMIN_API_KEY_STATUSES,
	ADMIN_API_KEYS_COPY,
} from '../config';
import { parseEmailFilter } from '../lib';

type AdminApiKeysFilterBarProps = {
	emailInput: string;
	emailError: string | null;
	status: AdminApiKeyStatus | undefined;
	canClear: boolean;
	onEmailChange: (email: string | null) => void;
	onStatusChange: (status: AdminApiKeyStatus | null) => void;
	onClearFilters: () => void;
};

export function AdminApiKeysFilterBar({
	emailInput,
	emailError,
	status,
	canClear,
	onEmailChange,
	onStatusChange,
	onClearFilters,
}: AdminApiKeysFilterBarProps): JSX.Element {
	const emailId = useId();
	const emailHintId = useId();
	const emailErrorId = useId();
	const [draft, setDraft] = useState(emailInput);
	const [error, setError] = useState(emailError);
	// Synced during render, not by remounting, so the field keeps focus after Filter.
	const [shownInput, setShownInput] = useState(emailInput);
	if (emailInput !== shownInput) {
		setShownInput(emailInput);
		setDraft(emailInput);
		setError(emailError);
	}

	const applyEmail = (): void => {
		const filter = parseEmailFilter(draft);
		if (filter.kind === 'invalid') {
			setError(filter.message);
			return;
		}
		setError(null);
		onEmailChange(filter.kind === 'valid' ? filter.email : null);
	};

	return (
		<div
			role="group"
			aria-label={ADMIN_API_KEYS_COPY.filters}
			// Top-aligned: the form and the Status row are equally tall, so their controls line up.
			className="flex flex-wrap items-start gap-4"
		>
			<div className="flex w-full flex-col gap-2 sm:w-auto">
				<form
					role="search"
					noValidate
					onSubmit={(event) => {
						event.preventDefault();
						applyEmail();
					}}
					className="flex items-end gap-2"
				>
					<div className="flex min-w-0 flex-1 flex-col gap-2">
						<Label htmlFor={emailId}>{ADMIN_API_KEYS_COPY.email}</Label>
						<Input
							id={emailId}
							type="email"
							inputMode="email"
							autoComplete="off"
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
							aria-invalid={error !== null || undefined}
							aria-describedby={
								error === null ? emailHintId : `${emailHintId} ${emailErrorId}`
							}
							className="sm:min-w-64"
						/>
					</div>
					<Button type="submit" variant="outline">
						{ADMIN_API_KEYS_COPY.applyEmail}
					</Button>
				</form>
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
			<div className="flex flex-wrap items-end gap-4">
				<FilterSelect
					label={ADMIN_API_KEYS_COPY.status}
					anyLabel={ADMIN_API_KEYS_COPY.anyStatus}
					values={ADMIN_API_KEY_STATUSES}
					labels={ADMIN_API_KEY_STATUS_LABELS}
					value={status}
					onChange={onStatusChange}
				/>
				{canClear ? <ClearFiltersButton onClick={onClearFilters} /> : null}
			</div>
		</div>
	);
}
