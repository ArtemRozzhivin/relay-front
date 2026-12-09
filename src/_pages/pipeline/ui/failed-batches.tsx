'use client';

import { type JSX, useId } from 'react';
import Link from 'next/link';

import {
	DeadLettersTable,
	DeadLettersTableSkeleton,
} from '@/widgets/dead-letters-table';

import type { Pipeline } from '@/entities/pipeline';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { ErrorState, H2, H3, Text } from '@/shared/ui';

import {
	BATCH_GROUP_TITLES,
	BATCH_TABLE_LABELS,
	batchesFoundOf,
	FAILED_BATCH_TYPES,
	PIPELINE_PAGE_COPY as COPY,
} from '../config';
import { usePipelineFailedBatches } from '../model';
import { LINK_CLASS_NAME } from './link-class-name';

type BatchType = (typeof FAILED_BATCH_TYPES)[number];

function NotAllFound({
	found,
	expected,
}: {
	found: number;
	expected: number;
}): JSX.Element {
	return (
		<Text variant="secondary">
			{batchesFoundOf(found, expected)}{' '}
			<Link href={ROUTING_PATH.FAILED_JOBS} className={LINK_CLASS_NAME}>
				{COPY.failedJobsLink}
			</Link>
			.
		</Text>
	);
}

type FailedBatchGroupProps = {
	pipeline: Pipeline;
	type: BatchType;
};

function FailedBatchGroup({
	pipeline,
	type,
}: FailedBatchGroupProps): JSX.Element {
	const headingId = useId();
	const { batches, expected, isLoading, isScanning, error, refetch } =
		usePipelineFailedBatches(pipeline, type);
	const errorState = error ? (
		<ErrorState
			title={COPY.failedBatchesError}
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={refetch}
		/>
	) : null;
	const isWaiting = isLoading || (isScanning && batches.length === 0);

	return (
		<section aria-labelledby={headingId} className="flex flex-col gap-3">
			<H3 id={headingId} className="text-base">
				{BATCH_GROUP_TITLES[type]}
			</H3>
			{isWaiting ? (
				<DeadLettersTableSkeleton showPipelineLink={false} />
			) : errorState !== null && batches.length === 0 ? (
				errorState
			) : (
				<>
					<DeadLettersTable
						items={batches}
						label={BATCH_TABLE_LABELS[type]}
						showPipelineLink={false}
						emptyState={<NotAllFound found={0} expected={expected} />}
					/>
					{errorState}
					{!isScanning &&
					errorState === null &&
					batches.length > 0 &&
					batches.length < expected ? (
						<NotAllFound found={batches.length} expected={expected} />
					) : null}
				</>
			)}
		</section>
	);
}

type FailedBatchesProps = {
	pipeline: Pipeline;
};

export function FailedBatches({
	pipeline,
}: FailedBatchesProps): JSX.Element | null {
	const headingId = useId();
	// Only a stage with dead letters is scanned: the scan costs up to 5 requests a type.
	const types = FAILED_BATCH_TYPES.filter(
		(type) => (pipeline.jobs[type]?.DEAD_LETTERED ?? 0) > 0,
	);

	if (types.length === 0) return null;

	return (
		<section aria-labelledby={headingId} className="flex flex-col gap-4">
			<div className="flex flex-col gap-1">
				<H2 id={headingId} className="text-xl">
					{COPY.failedBatches}
				</H2>
				<Text variant="secondary">{COPY.failedBatchesScanNote}</Text>
			</div>
			<ul className="flex list-disc flex-col gap-1 pl-5">
				<li>
					<Text>{COPY.finishedPipelineNote}</Text>
				</li>
				<li>
					<Text>{COPY.limitNote}</Text>
				</li>
			</ul>
			{types.map((type) => (
				<FailedBatchGroup key={type} pipeline={pipeline} type={type} />
			))}
		</section>
	);
}
