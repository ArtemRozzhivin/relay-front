'use client';

import type { JSX } from 'react';
import { Controller } from 'react-hook-form';

import {
	API_KEY_SCOPE_DESCRIPTIONS,
	API_KEY_SCOPE_LABELS,
	API_KEY_SCOPES,
	type ApiKeyScope,
	type CreatedApiKey,
} from '@/entities/api-key';

import { RATE_LIMIT_OVER_MESSAGE } from '@/shared/config';
import type { RetryAfterCountdown } from '@/shared/lib/hooks';
import {
	Button,
	Checkbox,
	Input,
	Label,
	StatusAnnouncer,
	Text,
} from '@/shared/ui';

import { useCreateApiKeyForm } from '../model';

interface CreateApiKeyFormProps {
	onCreated: (created: CreatedApiKey) => void;
	onCancel: () => void;
	rateLimit: RetryAfterCountdown;
}

function toggleScope(
	scopes: readonly ApiKeyScope[],
	scope: ApiKeyScope,
	checked: boolean,
): ApiKeyScope[] {
	return API_KEY_SCOPES.filter((candidate) =>
		candidate === scope ? checked : scopes.includes(candidate),
	);
}

export function CreateApiKeyForm({
	onCreated,
	onCancel,
	rateLimit,
}: CreateApiKeyFormProps): JSX.Element {
	const {
		formRef,
		control,
		errors,
		formError,
		onSubmit,
		isLoading,
		isBlocked,
	} = useCreateApiKeyForm({ onCreated, rateLimit });

	return (
		<form
			ref={formRef}
			onSubmit={onSubmit}
			noValidate
			className="flex flex-col gap-5"
		>
			<Controller
				name="name"
				control={control}
				render={({ field }) => (
					<div className="flex flex-col gap-2">
						<Label htmlFor="create-api-key-name">Name</Label>
						<Input
							id="create-api-key-name"
							autoComplete="off"
							aria-invalid={Boolean(errors.name)}
							aria-describedby={
								errors.name
									? 'create-api-key-name-hint create-api-key-name-error'
									: 'create-api-key-name-hint'
							}
							{...field}
						/>
						<Text id="create-api-key-name-hint" size="sm" variant="secondary">
							Where the key is used, for example “Shop sync”.
						</Text>
						{errors.name ? (
							<Text
								id="create-api-key-name-error"
								size="sm"
								className="text-destructive-text"
							>
								{errors.name.message}
							</Text>
						) : null}
					</div>
				)}
			/>
			<Controller
				name="scopes"
				control={control}
				render={({ field }) => (
					<fieldset
						className="flex flex-col gap-3"
						aria-describedby={
							errors.scopes ? 'create-api-key-scopes-error' : undefined
						}
					>
						<legend className="mb-3 text-sm leading-none font-medium">
							Scopes
						</legend>
						{API_KEY_SCOPES.map((scope) => (
							<div key={scope} className="flex items-start gap-3">
								<Checkbox
									id={`create-api-key-scope-${scope}`}
									className="mt-0.5"
									checked={field.value.includes(scope)}
									onCheckedChange={(checked) =>
										field.onChange(
											toggleScope(field.value, scope, checked === true),
										)
									}
									onBlur={field.onBlur}
									aria-invalid={Boolean(errors.scopes)}
									aria-describedby={`create-api-key-scope-${scope}-description`}
								/>
								<div className="flex flex-col gap-1">
									<Label htmlFor={`create-api-key-scope-${scope}`}>
										{API_KEY_SCOPE_LABELS[scope]}
									</Label>
									<Text
										id={`create-api-key-scope-${scope}-description`}
										size="sm"
										variant="secondary"
									>
										{API_KEY_SCOPE_DESCRIPTIONS[scope]}
									</Text>
								</div>
							</div>
						))}
						{errors.scopes ? (
							<Text
								id="create-api-key-scopes-error"
								size="sm"
								className="text-destructive-text"
							>
								{errors.scopes.message}
							</Text>
						) : null}
					</fieldset>
				)}
			/>
			{formError ? (
				<Text role="alert" size="sm" className="text-destructive-text">
					{/* Announced once when it appears, not on every tick of the countdown. */}
					<span aria-live="off">{formError}</span>
				</Text>
			) : null}
			<div className="flex justify-end gap-3">
				<Button
					type="button"
					variant="outline"
					color="secondary"
					onClick={onCancel}
				>
					Cancel
				</Button>
				<Button type="submit" aria-disabled={isLoading || isBlocked}>
					{isLoading ? 'Creating…' : 'Create key'}
				</Button>
			</div>
			<StatusAnnouncer message={isBlocked ? '' : RATE_LIMIT_OVER_MESSAGE} />
		</form>
	);
}
