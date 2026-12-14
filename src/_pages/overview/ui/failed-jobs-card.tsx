'use client';

import type { JSX } from 'react';
import { CircleCheck } from 'lucide-react';

import { useDeadLetters } from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import {
	EmptyState,
	LoadingAnnouncer,
	SectionCard,
	Skeleton,
	Text,
} from '@/shared/ui';

import { FAILED_COUNT_LIMIT, OVERVIEW_COPY as COPY } from '../config';
import { failedCountView } from '../lib';
import { CardState } from './card-state';
import { SectionLink } from './section-link';

const HEADING_ID = 'overview-failed-jobs';

function FailedCountSkeleton(): JSX.Element {
	return (
		<div className="flex flex-col gap-1">
			<LoadingAnnouncer label={COPY.loadingFailedJobs} />
			<Skeleton aria-hidden="true" className="h-10 w-32" />
			{/* The note's own lines at this width, so the count that usually comes moves nothing. */}
			<Text size="sm" aria-hidden="true" className="invisible">
				{COPY.failedJobsNote}
			</Text>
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

export function FailedJobsCard(): JSX.Element {
	const { jobs, hasMore, isLoading, error, refetch } = useDeadLetters(
		{},
		{ limit: FAILED_COUNT_LIMIT },
	);

	return (
		<SectionCard
			headingId={HEADING_ID}
			title={COPY.failedJobs}
			action={
				<SectionLink href={ROUTING_PATH.FAILED_JOBS}>
					{COPY.viewFailedJobs}
				</SectionLink>
			}
		>
			<CardState
				data={jobs.length > 0 ? jobs : null}
				isLoading={isLoading}
				error={error}
				onRetry={refetch}
				loading={<FailedCountSkeleton />}
				empty={
					<EmptyState
						icon={CircleCheck}
						title={COPY.noFailedJobs}
						description={COPY.noFailedJobsDescription}
					/>
				}
			>
				{(loaded) => <FailedCount count={loaded.length} hasMore={hasMore} />}
			</CardState>
		</SectionCard>
	);
}
