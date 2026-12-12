'use client';

import { type JSX, type ReactNode, useId } from 'react';
import { type LucideIcon, Repeat2, ShieldCheck } from 'lucide-react';

import {
	JobProgressBar,
	JobStatusAnnouncer,
	JobStatusBadge,
	JobTypeLabel,
	resultSummary,
	useJob,
} from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { Button, StatusAnnouncer, Text, TextLink } from '@/shared/ui';

import { SUBMIT_TEST_JOB_COPY } from '../config';
import type { TestJobAction, TestJobOutcome } from '../model';

type HighlightProps = {
	icon: LucideIcon;
	children: ReactNode;
};

function Highlight({ icon: Icon, children }: HighlightProps): JSX.Element {
	return (
		<div className="flex items-start gap-2 rounded-lg border border-primary bg-muted p-3">
			<Icon
				aria-hidden="true"
				className="mt-0.5 size-4 shrink-0 text-primary-text"
			/>
			<Text className="font-medium">{children}</Text>
		</div>
	);
}

type SubmittedTestJobProps = {
	outcome: TestJobOutcome;
	pending: TestJobAction | null;
	isBlocked: boolean;
	onSendAgain: () => void;
};

export function SubmittedTestJob({
	outcome,
	pending,
	isBlocked,
	onSendAgain,
}: SubmittedTestJobProps): JSX.Element {
	const sendAgainHintId = useId();
	// The submit wrote the answer into the cache, so this reads it, and socket updates, without a GET.
	const { job: cached } = useJob(outcome.job.id);
	const job = cached ?? outcome.job;
	const deduplicated = resultSummary(job)?.deduplicated === true;

	return (
		<div className="flex flex-col gap-4 border-t border-border pt-6">
			<div role="status">
				{outcome.job.replayed ? (
					<Highlight icon={Repeat2}>{SUBMIT_TEST_JOB_COPY.replayed}</Highlight>
				) : (
					<Text className="font-medium">{SUBMIT_TEST_JOB_COPY.submitted}</Text>
				)}
			</div>
			<div className="flex flex-wrap items-start gap-3">
				<JobTypeLabel type={job.type} className="font-medium" />
				<JobStatusBadge job={job} />
				<JobStatusAnnouncer key={job.id} job={job} />
			</div>
			<JobProgressBar job={job} />
			{deduplicated ? (
				<Highlight icon={ShieldCheck}>
					{SUBMIT_TEST_JOB_COPY.deduplicated}
				</Highlight>
			) : null}
			<div className="flex flex-col gap-1">
				<TextLink
					href={ROUTING_PATH.JOB_DETAILS(job.id)}
					underline="hover"
					className="self-start"
				>
					{SUBMIT_TEST_JOB_COPY.openJob}
				</TextLink>
				<Text size="sm" variant="secondary">
					{SUBMIT_TEST_JOB_COPY.openJobHint}
				</Text>
			</div>
			<div className="flex flex-col gap-2">
				<Button
					type="button"
					variant="outline"
					color="secondary"
					className="self-start"
					// aria-disabled, not disabled: focus stays on it while it sends or a wait runs.
					aria-disabled={pending !== null || isBlocked}
					aria-busy={pending === 'send-again'}
					aria-describedby={sendAgainHintId}
					onClick={onSendAgain}
				>
					{pending === 'send-again'
						? SUBMIT_TEST_JOB_COPY.sendingAgain
						: SUBMIT_TEST_JOB_COPY.sendAgain}
				</Button>
				<Text id={sendAgainHintId} size="sm" variant="secondary">
					{SUBMIT_TEST_JOB_COPY.sendAgainHint}
				</Text>
				{/* Screen readers don't reliably re-read a focused button's new name, so a live region does. */}
				<StatusAnnouncer
					message={
						pending === 'send-again' ? SUBMIT_TEST_JOB_COPY.sendingAgain : ''
					}
				/>
			</div>
		</div>
	);
}
