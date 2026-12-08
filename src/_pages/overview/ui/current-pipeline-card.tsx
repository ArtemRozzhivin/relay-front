'use client';

import type { JSX } from 'react';
import Link from 'next/link';

import { PipelineStages } from '@/widgets/pipeline-stages';

import { useCurrentPipeline } from '@/features/find-current-pipeline';

import type { Pipeline } from '@/entities/pipeline';

import { ROUTING_PATH } from '@/shared/config';
import { formatDateTime } from '@/shared/lib';
import { Button, EmptyState, ErrorState, Skeleton, Text } from '@/shared/ui';

import { OVERVIEW_COPY as COPY } from '../config';
import { useCurrentImportJob } from '../model';
import { OverviewSection, SectionLink } from './overview-section';

const HEADING_ID = 'overview-current-pipeline';

const SKELETON_STAGES = 4;

function CurrentPipelineSkeleton(): JSX.Element {
	return (
		<div className="flex flex-col gap-3" aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{COPY.loadingPipeline}
			</Text>
			{Array.from({ length: SKELETON_STAGES }, (_, stage) => (
				<Skeleton key={stage} aria-hidden="true" className="h-6 w-full" />
			))}
		</div>
	);
}

function NoPipelineYet(): JSX.Element {
	return (
		<EmptyState
			title={COPY.noPipeline}
			description={COPY.noPipelineDescription}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>{COPY.startImport}</Link>
				</Button>
			}
		/>
	);
}

function CurrentPipelineStages({
	pipeline,
}: {
	pipeline: Pipeline;
}): JSX.Element {
	const importJob = useCurrentImportJob(pipeline);

	return (
		<PipelineStages
			pipeline={pipeline}
			importJob={importJob}
			variant="compact"
		/>
	);
}

type CurrentPipelineCardProps = {
	className?: string;
};

export function CurrentPipelineCard({
	className,
}: CurrentPipelineCardProps): JSX.Element {
	const { pipeline, isLoading, error, refetch } = useCurrentPipeline();

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			onRetry={refetch}
		/>
	) : null;

	return (
		<OverviewSection
			headingId={HEADING_ID}
			title={COPY.currentPipeline}
			className={className}
			description={
				pipeline ? (
					<>
						{COPY.created}{' '}
						<time dateTime={pipeline.createdAt}>
							{formatDateTime(pipeline.createdAt)}
						</time>
					</>
				) : null
			}
			action={
				pipeline ? (
					<SectionLink href={ROUTING_PATH.PIPELINE_DETAILS(pipeline.id)}>
						{COPY.viewPipeline}
					</SectionLink>
				) : null
			}
		>
			{pipeline ? (
				<>
					<CurrentPipelineStages pipeline={pipeline} />
					{errorState}
				</>
			) : isLoading ? (
				<CurrentPipelineSkeleton />
			) : (
				(errorState ?? <NoPipelineYet />)
			)}
		</OverviewSection>
	);
}
