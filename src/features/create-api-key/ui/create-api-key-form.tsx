'use client';

import type { JSX } from 'react';
import { Controller } from 'react-hook-form';

import {
	API_KEY_SCOPE_DESCRIPTIONS,
	API_KEY_SCOPE_LABELS,
	API_KEY_SCOPES,
	type ApiKeyScope,
} from '@/entities/api-key';

import { RATE_LIMIT_OVER_MESSAGE } from '@/shared/config';
import {
	Button,
	Checkbox,
	Input,
	Label,
	StatusAnnouncer,
	Text,
} from '@/shared/ui';

import type { UseCreateApiKeyFormResult } from '../model';

const SCOPES_ERROR_ID = 'create-api-key-scopes-error';

interface CreateApiKeyFormProps {
	form: UseCreateApiKeyFormResult;
	onCancel: () => void;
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
	form,
	onCancel,
}: CreateApiKeyFormProps): JSX.Element {
	const {
		formRef,
		control,
		errors,
		formError,
		onSubmit,
		isLoading,
		isBlocked,
	} = form;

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
						<div className="flex items-baseline gap-1">
							<Label htmlFor="create-api-key-name">Name</Label>
							{/* For sighted users: aria-required already says it to screen readers. */}
							<Text as="span" size="sm" variant="secondary" aria-hidden="true">
								(required)
							</Text>
						</div>
						<Input
							id="create-api-key-name"
							autoComplete="off"
							aria-required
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
					<fieldset className="flex flex-col gap-2">
						<legend className="mb-2 text-sm leading-none font-medium">
							Scopes{' '}
							<Text as="span" size="sm" variant="secondary">
								(choose at least one)
							</Text>
						</legend>
						{API_KEY_SCOPES.map((scope, index) => (
							<Label
								key={scope}
								htmlFor={`create-api-key-scope-${scope}`}
								className="cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/60 has-[[data-state=checked]]:border-primary-text has-[[data-state=checked]]:bg-accent"
							>
								<Checkbox
									ref={index === 0 ? field.ref : undefined}
									id={`create-api-key-scope-${scope}`}
									className="mt-0.5"
									checked={field.value.includes(scope)}
									onCheckedChange={(checked) =>
										field.onChange(
											toggleScope(field.value, scope, checked === true),
										)
									}
									onBlur={field.onBlur}
									// Named by the scope alone: the label around it also holds the description.
									aria-labelledby={`create-api-key-scope-${scope}-label`}
									aria-invalid={Boolean(errors.scopes)}
									// On each box, not the fieldset: a screen reader reads a group's description unreliably.
									aria-describedby={
										errors.scopes
											? `create-api-key-scope-${scope}-description ${SCOPES_ERROR_ID}`
											: `create-api-key-scope-${scope}-description`
									}
								/>
								<span className="flex flex-col gap-1">
									<Text
										as="span"
										id={`create-api-key-scope-${scope}-label`}
										className="leading-none font-medium"
									>
										{API_KEY_SCOPE_LABELS[scope]}
									</Text>
									<Text
										as="span"
										id={`create-api-key-scope-${scope}-description`}
										size="xs"
										variant="secondary"
									>
										{API_KEY_SCOPE_DESCRIPTIONS[scope]}
									</Text>
								</span>
							</Label>
						))}
						{errors.scopes ? (
							<Text
								id={SCOPES_ERROR_ID}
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
					aria-disabled={isLoading}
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
