import type { JSX } from 'react';
import Link from 'next/link';

import {
	attemptsLabel,
	type Fact,
	FactList,
	isJobFinal,
	type Job,
} from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { formatDateTime, formatDuration, formatMoney } from '@/shared/lib';

import { JOB_DETAILS_COPY, tokensLabel } from '../config';
import { tookMs } from '../lib';
import { ReferenceValue } from './reference-value';

// The fake model's nominal costs are fractions of a cent.
const COST_FRACTION_DIGITS = 4;

function DateTime({ iso }: { iso: string }): JSX.Element {
	return <time dateTime={iso}>{formatDateTime(iso)}</time>;
}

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
			value: formatMoney(estimatedCostUsd, 'USD', {
				maximumFractionDigits: COST_FRACTION_DIGITS,
			}),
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
				<Link
					href={ROUTING_PATH.PIPELINE_DETAILS(job.pipelineId)}
					className="font-medium text-primary-text underline-offset-4 hover:underline"
				>
					{JOB_DETAILS_COPY.viewPipeline}
				</Link>
			),
		});
	}

	facts.push({
		key: 'reference',
		label: JOB_DETAILS_COPY.reference,
		value: <ReferenceValue value={job.correlationId} />,
	});

	return facts;
}

type JobFactsProps = {
	job: Job;
};

export function JobFacts({ job }: JobFactsProps): JSX.Element | null {
	return <FactList facts={jobFacts(job)} />;
}
