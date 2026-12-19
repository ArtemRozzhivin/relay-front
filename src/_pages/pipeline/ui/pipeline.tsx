'use client';

import type { JSX } from 'react';

import { PipelineStages } from '@/widgets/pipeline-stages';

import { useJob } from '@/entities/job';
import {
	isPipelineFinal,
	isSummaryStepFailed,
	type Pipeline,
	useGetPipeline,
} from '@/entities/pipeline';

import { rateLimitWait } from '@/shared/api';
import { API_ERROR_CODES, resolveErrorCopy } from '@/shared/config';
import { isUuid } from '@/shared/lib';
import { ErrorState, H2, PageShell } from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';
import { AiAllowanceBanner } from './ai-allowance-banner';
import { FailedBatches } from './failed-batches';
import { PipelineFailedNotice } from './pipeline-failed-notice';
import { PipelineHeader } from './pipeline-header';
import { PipelineSkeleton } from './pipeline-skeleton';
import { PipelineSummarySection } from './pipeline-summary-section';
import { SummaryStepRetry } from './summary-step-retry';

const NOT_FOUND_MESSAGE = resolveErrorCopy(API_ERROR_CODES.PIPELINE_NOT_FOUND);

function PipelineView({ pipeline }: { pipeline: Pipeline }): JSX.Element {
	const {
		job: importJob,
		isLoading: importJobLoading,
		error: importJobError,
		refetch: refetchImportJob,
	} = useJob(pipeline.importJobId);
	const record = isPipelineFinal(pipeline.status) ? pipeline.summary : null;

	return (
		<>
			<PipelineHeader pipeline={pipeline} importJob={importJob} />
			{pipeline.status === 'FAILED' ? <PipelineFailedNotice /> : null}
			<AiAllowanceBanner />
			<PipelineStages
				pipeline={pipeline}
				importJob={importJob}
				importJobLoading={importJobLoading}
				record={record}
				// The stage sections' H3 titles need a section of their own, not the failure notice's.
				heading={<H2 className="sr-only">{COPY.stages}</H2>}
				summaryAction={
					isSummaryStepFailed(pipeline) ? (
						<SummaryStepRetry pipeline={pipeline} />
					) : null
				}
			/>
			{importJobError ? (
				<ErrorState
					title={COPY.importJobError}
					message={importJobError.message}
					requestId={importJobError.requestId}
					retryAfterSeconds={rateLimitWait(importJobError)}
					onRetry={refetchImportJob}
				/>
			) : null}
			{record === null ? null : (
				<PipelineSummarySection pipeline={pipeline} summary={record} />
			)}
			<FailedBatches pipeline={pipeline} />
		</>
	);
}

type PipelinePageProps = {
	id: string;
};

function PipelineContent({ id }: PipelinePageProps): JSX.Element {
	// The API answers a non-UUID id with 400, so it is never asked.
	const validId = isUuid(id);
	const { pipeline, isLoading, error, refetch } = useGetPipeline(
		validId ? id : null,
	);

	// A 404 keeps the pipeline from the last answer in the cache, so the error decides first.
	if (!validId || error?.code === API_ERROR_CODES.PIPELINE_NOT_FOUND) {
		return (
			<ErrorState
				variant="not-found"
				titleAs="h1"
				title={COPY.notFoundTitle}
				message={NOT_FOUND_MESSAGE}
			/>
		);
	}

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={refetch}
		/>
	) : null;

	if (pipeline === undefined) {
		return isLoading || errorState === null ? <PipelineSkeleton /> : errorState;
	}

	return (
		<>
			{errorState}
			<PipelineView pipeline={pipeline} />
		</>
	);
}

export function PipelinePage({ id }: PipelinePageProps): JSX.Element {
	return (
		<PageShell>
			<PipelineContent id={id} />
		</PageShell>
	);
}
