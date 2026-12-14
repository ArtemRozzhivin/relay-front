'use client';

import { type JSX, type ReactNode, useId } from 'react';

import { resultSummary, useJob } from '@/entities/job';

import { rateLimitMessage } from '@/shared/config';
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
import type { TestJobFormState } from '../model';
import { SubmissionAnnouncer } from './submission-announcer';
import { SubmittedTestJob } from './submitted-test-job';

type TestJobCardProps = {
	title: string;
	description: string;
	submitLabel: string;
	form: TestJobFormState;
	children: ReactNode;
};

export function TestJobCard({
	title,
	description,
	submitLabel,
	form: {
		formRef,
		onSubmit,
		formError,
		outcome,
		answer,
		isOutcomeStale,
		pending,
		sendAgain,
		isBlocked,
		remaining,
	},
	children,
}: TestJobCardProps): JSX.Element {
	const titleId = useId();
	const waitId = useId();
	// The submit wrote the answer into the cache, so this reads it, and socket updates, without a GET.
	const { job: cached } = useJob(outcome?.job.id ?? null);
	const job = outcome ? (cached ?? outcome.job) : null;
	const deduplicated =
		job !== null && resultSummary(job)?.deduplicated === true;

	return (
		<section aria-labelledby={titleId}>
			<Card>
				<CardHeader>
					<CardTitle>
						<H2 id={titleId}>{title}</H2>
					</CardTitle>
					<CardDescription>{description}</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-6">
					<form
						ref={formRef}
						onSubmit={onSubmit}
						noValidate
						onKeyDown={(event) => {
							// A held Enter repeats the submit, and a fast answer would let each repeat start a job.
							if (event.key === 'Enter' && event.repeat) event.preventDefault();
						}}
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
							aria-disabled={pending !== null || isBlocked}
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
					{outcome && job ? (
						<SubmittedTestJob
							outcome={outcome}
							job={job}
							deduplicated={deduplicated}
							isStale={isOutcomeStale}
							pending={pending}
							isBlocked={isBlocked}
							onSendAgain={() => void sendAgain()}
						/>
					) : null}
					<SubmissionAnnouncer answer={answer} deduplicated={deduplicated} />
				</CardContent>
			</Card>
		</section>
	);
}
