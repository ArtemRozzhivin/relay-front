'use client';

import type { JSX } from 'react';
import Link from 'next/link';

import { RetryJobButton } from '@/features/retry-job';

import type { Pipeline } from '@/entities/pipeline';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { ErrorState, Skeleton, Text } from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';
import { usePipelineFailedBatches } from '../model';
import { LINK_CLASS_NAME } from './link-class-name';

type SummaryStepRetryProps = {
	pipeline: Pipeline;
};

export function SummaryStepRetry({
	pipeline,
}: SummaryStepRetryProps): JSX.Element {
	const { batches, isLoading, isScanning, error, refetch } =
		usePipelineFailedBatches(pipeline, 'pipeline.finalize');
	const [step] = batches;

	if (step !== undefined) return <RetryJobButton job={step} />;

	if (isLoading || isScanning) {
		return (
			<div aria-busy="true">
				<Text as="span" role="status" className="sr-only">
					{COPY.summaryStepLoading}
				</Text>
				<Skeleton aria-hidden="true" className="h-9 w-20 rounded-full" />
			</div>
		);
	}

	if (error) {
		return (
			<ErrorState
				title={COPY.summaryStepError}
				message={error.message}
				requestId={error.requestId}
				retryAfterSeconds={rateLimitWait(error)}
				onRetry={refetch}
			/>
		);
	}

	return (
		<Text variant="secondary">
			{COPY.summaryStepMissing}{' '}
			<Link href={ROUTING_PATH.FAILED_JOBS} className={LINK_CLASS_NAME}>
				{COPY.failedJobsLink}
			</Link>
			.
		</Text>
	);
}
