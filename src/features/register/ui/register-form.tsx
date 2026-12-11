'use client';

import type { JSX } from 'react';
import { Controller } from 'react-hook-form';
import Link from 'next/link';

import { RATE_LIMIT_OVER_MESSAGE } from '@/shared/config';
import { PASSWORD_MIN_LENGTH } from '@/shared/lib';
import { Button, Input, Label, StatusAnnouncer, Text } from '@/shared/ui';

import { useRegisterForm } from '../model';

const EMAIL_ERROR_ID = 'register-email-error';
const PASSWORD_HINT_ID = 'register-password-hint';
const PASSWORD_ERROR_ID = 'register-password-error';

export type RegisterFormProps = {
	next: string | null;
	signInHref: string;
};

export function RegisterForm({
	next,
	signInHref,
}: RegisterFormProps): JSX.Element {
	const {
		formRef,
		control,
		errors,
		formError,
		isEmailTaken,
		onSubmit,
		isLoading,
		isBlocked,
	} = useRegisterForm({ next, signInHref });

	return (
		<form
			ref={formRef}
			onSubmit={onSubmit}
			noValidate
			className="flex flex-col gap-4"
		>
			<Controller
				name="email"
				control={control}
				render={({ field }) => (
					<div className="flex flex-col gap-2">
						<Label htmlFor="register-email">Email</Label>
						<Input
							id="register-email"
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
						<Label htmlFor="register-password">Password</Label>
						<Input
							id="register-password"
							type="password"
							autoComplete="new-password"
							aria-invalid={Boolean(errors.password)}
							aria-describedby={
								errors.password
									? `${PASSWORD_HINT_ID} ${PASSWORD_ERROR_ID}`
									: PASSWORD_HINT_ID
							}
							{...field}
						/>
						<Text id={PASSWORD_HINT_ID} size="xs" variant="secondary">
							At least {PASSWORD_MIN_LENGTH} characters.
						</Text>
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
					{isEmailTaken ? (
						<>
							{' '}
							<Link
								href={signInHref}
								className="font-medium text-primary-text underline underline-offset-4"
							>
								Sign in
							</Link>
						</>
					) : null}
				</Text>
			) : null}
			<Button type="submit" aria-disabled={isLoading || isBlocked}>
				{isLoading ? 'Creating your account…' : 'Create account'}
			</Button>
			<StatusAnnouncer message={isBlocked ? '' : RATE_LIMIT_OVER_MESSAGE} />
		</form>
	);
}
