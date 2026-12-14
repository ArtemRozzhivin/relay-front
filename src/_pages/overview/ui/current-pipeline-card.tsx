'use client';

import type { JSX, ReactNode } from 'react';
import Link from 'next/link';

import { PipelineStages } from '@/widgets/pipeline-stages';

import { useCurrentPipeline } from '@/features/find-current-pipeline';

import { type Pipeline, PipelineStatusAnnouncer } from '@/entities/pipeline';

import { ROUTING_PATH } from '@/shared/config';
import {
	Button,
	DateTime,
	EmptyState,
	LoadingAnnouncer,
	SectionCard,
	Skeleton,
} from '@/shared/ui';

import { OVERVIEW_COPY as COPY } from '../config';
import { CardState } from './card-state';
import { SectionLink } from './section-link';

const HEADING_ID = 'overview-current-pipeline';

// Shaped like a finished pipeline: the import's result line, two batch bars, the summary's badge.
const SKELETON_STAGES = [
	{ bar: false, detail: true },
	{ bar: true, detail: true },
	{ bar: true, detail: true },
	{ bar: false, detail: false },
] as const;

function CurrentPipelineSkeleton(): JSX.Element {
	return (
		<div className="flex flex-col gap-3">
			<LoadingAnnouncer label={COPY.loadingPipeline} />
			{SKELETON_STAGES.map(({ bar, detail }, stage) => (
				<div key={stage} aria-hidden="true" className="flex flex-col gap-1">
					<div className="flex items-center justify-between gap-3">
						<Skeleton className="h-5 w-28" />
						<Skeleton className="h-5 w-20 rounded-4xl" />
					</div>
					{bar ? <Skeleton className="h-1 w-full" /> : null}
					{detail ? <Skeleton className="h-5 w-40" /> : null}
				</div>
			))}
		</div>
	);
}

function createdLine(pipeline: Pipeline | null, isLoading: boolean): ReactNode {
	if (pipeline) {
		return (
			<>
				{COPY.created} <DateTime iso={pipeline.createdAt} />
			</>
		);
	}
	return isLoading ? (
		<Skeleton aria-hidden="true" className="h-5 w-48" />
	) : null;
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

type CurrentPipelineCardProps = {
	className?: string;
};

export function CurrentPipelineCard({
	className,
}: CurrentPipelineCardProps): JSX.Element {
	const { pipeline, importJob, isLoading, error, refetch } =
		useCurrentPipeline();

	return (
		<SectionCard
			headingId={HEADING_ID}
			title={COPY.currentPipeline}
			className={className}
			description={createdLine(pipeline, isLoading)}
			action={
				pipeline ? (
					<SectionLink href={ROUTING_PATH.PIPELINE_DETAILS(pipeline.id)}>
						{COPY.viewPipeline}
					</SectionLink>
				) : null
			}
		>
			<CardState
				data={pipeline}
				isLoading={isLoading}
				error={error}
				onRetry={refetch}
				loading={<CurrentPipelineSkeleton />}
				empty={<NoPipelineYet />}
			>
				{(shown) => (
					<>
						<PipelineStages
							pipeline={shown}
							importJob={importJob}
							variant="compact"
						/>
						<PipelineStatusAnnouncer key={shown.id} status={shown.status} />
					</>
				)}
			</CardState>
		</SectionCard>
	);
}
