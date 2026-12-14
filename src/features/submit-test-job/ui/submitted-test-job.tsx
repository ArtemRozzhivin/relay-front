'use client';

import { type JSX, type ReactNode, useId } from 'react';
import { type LucideIcon, Repeat2, ShieldCheck } from 'lucide-react';

import {
	isJobFinal,
	type Job,
	JobProgressBar,
	JobStatusAnnouncer,
	JobStatusBadge,
	JobTypeLabel,
	jobTypeLabel,
} from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { cn } from '@/shared/lib';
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
	job: Job;
	deduplicated: boolean;
	isStale: boolean;
	pending: TestJobAction | null;
	isBlocked: boolean;
	onSendAgain: () => void;
};

export function SubmittedTestJob({
	outcome,
	job,
	deduplicated,
	isStale,
	pending,
	isBlocked,
	onSendAgain,
}: SubmittedTestJobProps): JSX.Element {
	const sendAgainHintId = useId();
	// Both cards can show a result: the type tells their link and button apart.
	const forType = (
		<span className="sr-only">{` (${jobTypeLabel(job.type)})`}</span>
	);
	// Held for a mock job's progress (a charge has none), so its first report moves nothing below.
	const reservesProgress = job.type === 'MOCK' && !isJobFinal(job.status);

	return (
		<div
			aria-busy={isStale}
			className={cn(
				'flex flex-col gap-4 border-t border-border pt-6 transition-opacity',
				isStale && 'opacity-60',
			)}
		>
			{outcome.job.replayed ? (
				<Highlight icon={Repeat2}>{SUBMIT_TEST_JOB_COPY.replayed}</Highlight>
			) : (
				<Text className="font-medium">{SUBMIT_TEST_JOB_COPY.submitted}</Text>
			)}
			<div className="flex flex-wrap items-start gap-3">
				<JobTypeLabel type={job.type} className="font-medium" />
				<JobStatusBadge job={job} />
				<JobStatusAnnouncer key={job.id} job={job} />
			</div>
			<div className={reservesProgress ? 'min-h-6.5' : 'empty:hidden'}>
				<JobProgressBar job={job} />
			</div>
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
					{forType}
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
					{forType}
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
