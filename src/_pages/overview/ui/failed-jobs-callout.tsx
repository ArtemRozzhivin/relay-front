'use client';

import type { JSX } from 'react';
import { CircleAlert } from 'lucide-react';

import { useDeadLetters } from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { Text, TextLink } from '@/shared/ui';

import { COUNT_LIMIT, failedCallout, OVERVIEW_COPY as COPY } from '../config';
import { failedCountView } from '../lib';

export function FailedJobsCallout(): JSX.Element | null {
	const { jobs, hasMore } = useDeadLetters({}, { limit: COUNT_LIMIT });

	if (jobs.length === 0) return null;

	const { value, noun, pronoun } = failedCountView(jobs.length, hasMore);

	return (
		<div
			data-slot="failed-jobs-callout"
			className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 dark:bg-destructive/10"
		>
			<CircleAlert
				aria-hidden="true"
				className="size-4 shrink-0 text-destructive-text"
			/>
			<Text className="min-w-0 grow basis-64">
				{failedCallout(value, noun, pronoun)}
			</Text>
			<TextLink
				href={ROUTING_PATH.FAILED_JOBS}
				underline="hover"
				className="text-body-sm text-destructive-text"
			>
				{COPY.reviewFailedJobs}
			</TextLink>
		</div>
	);
}
