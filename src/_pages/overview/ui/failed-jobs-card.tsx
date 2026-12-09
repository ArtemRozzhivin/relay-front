'use client';

import type { JSX } from 'react';
import { CircleCheck } from 'lucide-react';

import { useDeadLetters } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { EmptyState, ErrorState, Skeleton, Text } from '@/shared/ui';

import { FAILED_COUNT_LIMIT, OVERVIEW_COPY as COPY } from '../config';
import { failedCountView } from '../lib';
import { OverviewSection, SectionLink } from './overview-section';

const HEADING_ID = 'overview-failed-jobs';

function FailedCountSkeleton(): JSX.Element {
	return (
		<div aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{COPY.loadingFailedJobs}
			</Text>
			<Skeleton aria-hidden="true" className="h-10 w-32" />
		</div>
	);
}

function FailedCount({
	count,
	hasMore,
}: {
	count: number;
	hasMore: boolean;
}): JSX.Element {
	const { value, noun } = failedCountView(count, hasMore);

	return (
		<div className="flex flex-col gap-1">
			<Text className="flex items-baseline gap-2">
				<Text as="span" size="4xl" className="font-semibold">
					{value}
				</Text>
				<Text as="span" variant="secondary">
					{noun}
				</Text>
			</Text>
			<Text size="sm" variant="secondary">
				{COPY.failedJobsNote}
			</Text>
		</div>
	);
}

type FailedJobsCardProps = {
	className?: string;
};

export function FailedJobsCard({
	className,
}: FailedJobsCardProps): JSX.Element {
	const { jobs, hasMore, isLoading, error, refetch } = useDeadLetters(
		{},
		{ limit: FAILED_COUNT_LIMIT },
	);
	const hasCount = jobs.length > 0;

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={refetch}
		/>
	) : null;

	return (
		<OverviewSection
			headingId={HEADING_ID}
			title={COPY.failedJobs}
			className={className}
			action={
				<SectionLink href={ROUTING_PATH.FAILED_JOBS}>
					{COPY.viewFailedJobs}
				</SectionLink>
			}
		>
			{hasCount ? (
				<>
					<FailedCount count={jobs.length} hasMore={hasMore} />
					{errorState}
				</>
			) : isLoading ? (
				<FailedCountSkeleton />
			) : (
				(errorState ?? (
					<EmptyState
						icon={CircleCheck}
						title={COPY.noFailedJobs}
						description={COPY.noFailedJobsDescription}
					/>
				))
			)}
		</OverviewSection>
	);
}
