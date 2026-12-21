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
	Panel,
	PanelBody,
	PanelHeader,
	RelativeTime,
	Skeleton,
} from '@/shared/ui';

import { OVERVIEW_COPY as COPY } from '../config';
import { isPipelineRecent, pipelineFacts } from '../lib';
import { SectionLink } from './section-link';

const HEADING_ID = 'overview-latest-pipeline';

const FACTS_CLASS_NAME = 'border-t border-border px-4 py-3 sm:grid-cols-4';

const SKELETON_FACTS = 4;

function SectionContent({
	children,
	...header
}: {
	children?: ReactNode;
	status?: ReactNode;
	description?: ReactNode;
	action?: ReactNode;
}): JSX.Element {
	return (
		<>
			<PanelHeader
				headingId={HEADING_ID}
				title={COPY.latestPipeline}
				className={children ? undefined : 'border-b-0'}
				{...header}
			/>
			{children}
		</>
	);
}

// Shaped like a finished run: the track, then its counts.
function PipelineSkeleton({ counts }: { counts: boolean }): JSX.Element {
	return (
		<SectionContent
			status={<Skeleton aria-hidden="true" className="h-5 w-20" />}
			description={
				<span aria-hidden="true" className="invisible">
					{COPY.started}
				</span>
			}
		>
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
		</SectionContent>
	);
}

function PipelineTrack({
	pipeline,
	importJob,
	errorState,
}: {
	pipeline: Pipeline;
	importJob: Job | null;
	errorState: ReactNode;
}): JSX.Element {
	const facts = pipelineFacts(pipeline);

	return (
		<SectionContent
			status={
				<>
					<PipelineStatusBadge status={pipeline.status} />
					<PipelineStatusAnnouncer key={pipeline.id} status={pipeline.status} />
				</>
			}
			description={
				<>
					{COPY.started}{' '}
					<RelativeTime iso={pipeline.createdAt} className="text-body-xs" />
				</>
			}
			action={
				<SectionLink href={ROUTING_PATH.PIPELINE_DETAILS(pipeline.id)}>
					{COPY.viewPipeline}
				</SectionLink>
			}
		>
			<RelayTrack pipeline={pipeline} importJob={importJob} className="p-4" />
			{facts.length > 0 ? (
				<FactList facts={facts} className={FACTS_CLASS_NAME} />
			) : null}
			{errorState === null ? null : (
				<PanelBody className="border-t border-border">{errorState}</PanelBody>
			)}
		</SectionContent>
	);
}

function StartImportInvite({
	last,
	errorState,
}: {
	last: Pipeline | null;
	errorState: ReactNode;
}): JSX.Element {
	return (
		<SectionContent
			description={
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
				)
			}
			action={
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
			}
		>
			{errorState === null ? null : <PanelBody>{errorState}</PanelBody>}
		</SectionContent>
	);
}

export function LatestPipeline(): JSX.Element {
	const { pipeline, importJob, isLoading, error, refetch } =
		useCurrentPipeline();
	const now = useNow(RELATIVE_TIME_REFRESH_MS);

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={refetch}
		/>
	) : null;

	let content: ReactNode;
	if (pipeline !== null && isPipelineRecent(pipeline, now)) {
		content = (
			<PipelineTrack
				pipeline={pipeline}
				importJob={importJob}
				errorState={errorState}
			/>
		);
	} else if (pipeline === null && isLoading) {
		// The counts come with the summary, which only a pipeline whose import succeeded can have.
		content = (
			<PipelineSkeleton
				counts={importJob === null || importJob.status === 'SUCCEEDED'}
			/>
		);
	} else if (pipeline === null && errorState !== null) {
		content = (
			<SectionContent>
				<PanelBody>{errorState}</PanelBody>
			</SectionContent>
		);
	} else {
		content = <StartImportInvite last={pipeline} errorState={errorState} />;
	}

	// Only the contents swap between states: the section stays, so its name and a rescued focus hold.
	return (
		<Panel as="section" aria-labelledby={HEADING_ID}>
			{content}
		</Panel>
	);
}
