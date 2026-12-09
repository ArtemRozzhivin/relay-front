'use client';

import { type JSX, type ReactNode, useId } from 'react';
import type { FieldValues } from 'react-hook-form';

import { rateLimitMessage } from '@/shared/config';
import type { RetryAfterCountdown } from '@/shared/lib/hooks';
import {
	Button,
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
	H2,
	Text,
} from '@/shared/ui';

import { SUBMIT_TEST_JOB_COPY } from '../config';
import type { TestJobForm } from '../model';
import { SubmittedTestJob } from './submitted-test-job';

type TestJobCardProps<TInput extends FieldValues, TValues> = {
	title: string;
	description: string;
	submitLabel: string;
	form: TestJobForm<TInput, TValues>;
	rateLimit: RetryAfterCountdown;
	children: ReactNode;
};

export function TestJobCard<TInput extends FieldValues, TValues>({
	title,
	description,
	submitLabel,
	form: { onSubmit, formError, outcome, pending, sendAgain },
	rateLimit: { isBlocked, remaining },
	children,
}: TestJobCardProps<TInput, TValues>): JSX.Element {
	const titleId = useId();
	const waitId = useId();

	return (
		<section aria-labelledby={titleId}>
			<Card>
				<CardHeader>
					<CardTitle>
						<H2 id={titleId} className="text-xl">
							{title}
						</H2>
					</CardTitle>
					<CardDescription>{description}</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-6">
					<form
						onSubmit={onSubmit}
						noValidate
						aria-labelledby={titleId}
						className="flex flex-col gap-4"
					>
						{children}
						{formError ? (
							<Text role="alert" size="sm" className="text-destructive-text">
								{formError}
							</Text>
						) : null}
						{isBlocked ? (
							<Text id={waitId} role="timer" size="sm" variant="secondary">
								{rateLimitMessage(remaining)}
							</Text>
						) : null}
						<Button
							type="submit"
							className="self-start"
							disabled={pending !== null || isBlocked}
							aria-busy={pending === 'submit'}
							aria-describedby={isBlocked ? waitId : undefined}
							onClick={(event) => {
								// A double click is one intent, even when the first answer came back before its second click.
								if (event.detail > 1) event.preventDefault();
							}}
						>
							{pending === 'submit'
								? SUBMIT_TEST_JOB_COPY.submitting
								: submitLabel}
						</Button>
					</form>
					{outcome ? (
						<SubmittedTestJob
							outcome={outcome}
							pending={pending}
							isBlocked={isBlocked}
							onSendAgain={() => void sendAgain()}
						/>
					) : null}
				</CardContent>
			</Card>
		</section>
	);
}
