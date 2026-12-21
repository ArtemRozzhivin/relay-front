'use client';

import type { JSX, ReactNode } from 'react';
import Link from 'next/link';

import { RelayTrack, RelayTrackSkeleton } from '@/widgets/pipeline-stages';

import { useCurrentPipeline } from '@/features/find-current-pipeline';

import { type Job } from '@/entities/job';
import {
	type Pipeline,
	PipelineStatusAnnouncer,
	PipelineStatusBadge,
} from '@/entities/pipeline';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { RELATIVE_TIME_REFRESH_MS } from '@/shared/lib';
import { useNow } from '@/shared/lib/hooks';
import {
	Button,
	ErrorState,
	FactList,
	FactListSkeleton,
	LoadingAnnouncer,
	PanelBody,
	RelativeTime,
	SectionCard,
	Skeleton,
} from '@/shared/ui';

import { OVERVIEW_COPY as COPY } from '../config';
import { isPipelineRecent, pipelineFacts } from '../lib';
import { SectionLink } from './section-link';

const HEADING_ID = 'overview-latest-pipeline';

const FACTS_CLASS_NAME = 'border-t border-border px-4 py-3 sm:grid-cols-4';

const SKELETON_FACTS = 4;

type SectionParts = {
	status?: ReactNode;
	description?: ReactNode;
	action?: ReactNode;
	content?: ReactNode;
};

// Shaped like a finished run: the track, then its counts.
function skeletonParts(counts: boolean): SectionParts {
	return {
		status: <Skeleton aria-hidden="true" className="h-5 w-20" />,
		description: (
			<span aria-hidden="true" className="invisible">
				{COPY.started}
			</span>
		),
		content: (
			<>
				<LoadingAnnouncer label={COPY.loadingPipeline} />
				<div aria-hidden="true">
					<RelayTrackSkeleton className="p-4" />
					{counts ? (
						<FactListSkeleton
							count={SKELETON_FACTS}
							className={FACTS_CLASS_NAME}
						/>
					) : null}
				</div>
			</>
		),
	};
}

function trackParts(
	pipeline: Pipeline,
	importJob: Job | null,
	errorState: ReactNode,
): SectionParts {
	const facts = pipelineFacts(pipeline);

	return {
		status: (
			<>
				<PipelineStatusBadge status={pipeline.status} />
				<PipelineStatusAnnouncer key={pipeline.id} status={pipeline.status} />
			</>
		),
		description: (
			<>
				{COPY.started}{' '}
				<RelativeTime iso={pipeline.createdAt} className="text-body-xs" />
			</>
		),
		action: (
			<SectionLink href={ROUTING_PATH.PIPELINE_DETAILS(pipeline.id)}>
				{COPY.viewPipeline}
			</SectionLink>
		),
		content: (
			<>
				<RelayTrack pipeline={pipeline} importJob={importJob} className="p-4" />
				{facts.length > 0 ? (
					<FactList facts={facts} className={FACTS_CLASS_NAME} />
				) : null}
				{errorState === null ? null : (
					<PanelBody className="border-t border-border">{errorState}</PanelBody>
				)}
			</>
		),
	};
}

function inviteParts(
	last: Pipeline | null,
	errorState: ReactNode,
): SectionParts {
	return {
		description:
			last === null ? (
				COPY.noPipeline
			) : (
				<>
					{COPY.noPipelineRunning}{' '}
					<RelativeTime
						iso={last.finishedAt ?? last.createdAt}
						className="text-body-xs"
					/>
					.
				</>
			),
		action: (
			<>
				{last === null ? null : (
					<SectionLink href={ROUTING_PATH.PIPELINE_DETAILS(last.id)}>
						{COPY.viewPipeline}
					</SectionLink>
				)}
				<Button asChild variant="outline" size="sm">
					<Link href={ROUTING_PATH.IMPORTS.NEW}>{COPY.startImport}</Link>
				</Button>
			</>
		),
		content: errorState === null ? null : <PanelBody>{errorState}</PanelBody>,
	};
}

export function LatestPipeline(): JSX.Element {
	const { pipeline, importJob, isLoading, error, retry } = useCurrentPipeline();
	const now = useNow(RELATIVE_TIME_REFRESH_MS);

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={retry}
		/>
	) : null;

	let parts: SectionParts;
	if (pipeline !== null && isPipelineRecent(pipeline, now)) {
		parts = trackParts(pipeline, importJob, errorState);
	} else if (pipeline === null && isLoading) {
		// The counts come with the summary, which only a pipeline whose import succeeded can have.
		parts = skeletonParts(
			importJob === null || importJob.status === 'SUCCEEDED',
		);
	} else if (pipeline === null && errorState !== null) {
		parts = { content: <PanelBody>{errorState}</PanelBody> };
	} else {
		parts = inviteParts(pipeline, errorState);
	}
	const { content, ...header } = parts;

	// Only the header's parts and the contents swap between states: the section stays, so its name
	// and a rescued focus hold.
	return (
		<SectionCard
			headingId={HEADING_ID}
			title={COPY.latestPipeline}
			flush
			{...header}
		>
			{content}
		</SectionCard>
	);
}
