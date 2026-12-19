import type { JSX } from 'react';

import {
	attemptsLabel,
	formatAiCost,
	isJobFinal,
	type Job,
	progressView,
} from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { cn, formatDuration } from '@/shared/lib';
import {
	CopyableReference,
	DateTime,
	type Fact,
	Text,
	TextLink,
} from '@/shared/ui';

import { JOB_DETAILS_COPY, tokensLabel } from '../config';
import { tookMs } from '../lib';

function jobFacts(job: Job): Fact[] {
	const facts: Fact[] = [
		{
			key: 'attempts',
			label: JOB_DETAILS_COPY.attempts,
			value: attemptsLabel(job),
		},
		{
			key: 'createdAt',
			label: JOB_DETAILS_COPY.created,
			value: <DateTime iso={job.createdAt} />,
		},
	];

	if (job.startedAt !== null) {
		facts.push({
			key: 'startedAt',
			label: JOB_DETAILS_COPY.latestStart,
			value: <DateTime iso={job.startedAt} />,
		});
	}

	// An event doesn't carry finishedAt: a job running again keeps its old one until refetched.
	if (isJobFinal(job.status) && job.finishedAt !== null) {
		facts.push({
			key: 'finishedAt',
			label: JOB_DETAILS_COPY.finished,
			value: <DateTime iso={job.finishedAt} />,
		});
	}

	const progress = progressView(job);
	// A finished job's Result already counts what it got through.
	if (
		isJobFinal(job.status) &&
		job.status !== 'SUCCEEDED' &&
		progress.kind !== 'none'
	) {
		facts.push({
			key: 'progress',
			label: JOB_DETAILS_COPY.progress,
			value: progress.label,
		});
	}

	const took = tookMs(job);
	if (took !== null) {
		facts.push({
			key: 'took',
			label: JOB_DETAILS_COPY.took,
			value: formatDuration(took),
		});
	}

	const { estimatedCostUsd, tokensIn, tokensOut } = job.modelUsage;
	if (estimatedCostUsd > 0) {
		facts.push({
			key: 'aiCost',
			label: JOB_DETAILS_COPY.aiCost,
			value: formatAiCost(estimatedCostUsd),
		});
	}
	if (tokensIn > 0 || tokensOut > 0) {
		facts.push({
			key: 'aiTokens',
			label: JOB_DETAILS_COPY.aiTokens,
			value: tokensLabel(tokensIn, tokensOut),
		});
	}

	if (job.pipelineId !== null) {
		facts.push({
			key: 'pipeline',
			label: JOB_DETAILS_COPY.pipeline,
			value: (
				<TextLink
					href={ROUTING_PATH.PIPELINE_DETAILS(job.pipelineId)}
					underline="hover"
				>
					{JOB_DETAILS_COPY.viewPipeline}
				</TextLink>
			),
		});
	}

	facts.push({
		key: 'reference',
		label: JOB_DETAILS_COPY.reference,
		value: (
			<CopyableReference value={job.correlationId} className="text-body-xs" />
		),
		wide: true,
	});

	return facts;
}

type JobFactsProps = {
	job: Job;
};

export function JobFacts({ job }: JobFactsProps): JSX.Element {
	return (
		<dl className="flex flex-col">
			{jobFacts(job).map(({ key, label, value, wide = false }) => (
				<div
					key={key}
					className={cn(
						'flex gap-3 border-b border-border py-2 first:pt-0 last:border-b-0 last:pb-0',
						wide ? 'flex-col gap-1' : 'items-baseline',
					)}
				>
					<dt className="w-28 shrink-0">
						<Text as="span" size="xs" variant="secondary">
							{label}
						</Text>
					</dt>
					<dd className="min-w-0 flex-1">
						<Text as="div" className="break-words tabular-nums">
							{value}
						</Text>
					</dd>
				</div>
			))}
		</dl>
	);
}
