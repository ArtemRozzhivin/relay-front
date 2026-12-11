'use client';

import type { JSX } from 'react';
import { Controller } from 'react-hook-form';

import { RATE_LIMIT_OVER_MESSAGE } from '@/shared/config';
import { Button, Input, Label, StatusAnnouncer, Text } from '@/shared/ui';

import { useSignInForm } from '../model';

const EMAIL_ERROR_ID = 'sign-in-email-error';
const PASSWORD_ERROR_ID = 'sign-in-password-error';

export type SignInFormProps = {
	next: string | null;
};

export function SignInForm({ next }: SignInFormProps): JSX.Element {
	const {
		formRef,
		control,
		errors,
		formError,
		isAccountReady,
		onSubmit,
		isLoading,
		isBlocked,
	} = useSignInForm(next);

	return (
		<form
			ref={formRef}
			onSubmit={onSubmit}
			noValidate
			className="flex flex-col gap-4"
		>
			{isAccountReady ? (
				<div role="status" className="rounded-lg bg-muted px-3 py-2">
					<Text>Your account is ready. Sign in to continue.</Text>
				</div>
			) : null}
			<Controller
				name="email"
				control={control}
				render={({ field }) => (
					<div className="flex flex-col gap-2">
						<Label htmlFor="sign-in-email">Email</Label>
						<Input
							id="sign-in-email"
							type="email"
							autoComplete="email"
							aria-invalid={Boolean(errors.email)}
							aria-describedby={errors.email ? EMAIL_ERROR_ID : undefined}
							{...field}
						/>
						{errors.email ? (
							<Text
								id={EMAIL_ERROR_ID}
								size="sm"
								className="text-destructive-text"
							>
								{errors.email.message}
							</Text>
						) : null}
					</div>
				)}
			/>
			<Controller
				name="password"
				control={control}
				render={({ field }) => (
					<div className="flex flex-col gap-2">
						<Label htmlFor="sign-in-password">Password</Label>
						<Input
							id="sign-in-password"
							type="password"
							autoComplete="current-password"
							aria-invalid={Boolean(errors.password)}
							aria-describedby={errors.password ? PASSWORD_ERROR_ID : undefined}
							{...field}
						/>
						{errors.password ? (
							<Text
								id={PASSWORD_ERROR_ID}
								size="sm"
								className="text-destructive-text"
							>
								{errors.password.message}
							</Text>
						) : null}
					</div>
				)}
			/>
			{formError ? (
				<Text role="alert" size="sm" className="text-destructive-text">
					{/* Announced once when it appears, not on every tick of the countdown. */}
					<span aria-live="off">{formError}</span>
				</Text>
			) : null}
			<Button type="submit" aria-disabled={isLoading || isBlocked}>
				{isLoading ? 'Signing in…' : 'Sign in'}
			</Button>
			<StatusAnnouncer message={isBlocked ? '' : RATE_LIMIT_OVER_MESSAGE} />
		</form>
	);
}
