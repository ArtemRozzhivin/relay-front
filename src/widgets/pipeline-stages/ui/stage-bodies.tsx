'use client';

import type { JSX } from 'react';

import { DownloadErrorReportButton } from '@/features/download-error-report';

import {
	JobErrorMessage,
	JobProgressBar,
	JobResultSummary,
} from '@/entities/job';

import { Progress, Text } from '@/shared/ui';

import { PIPELINE_STAGES_COPY as COPY } from '../config';
import type { BatchStage, ImportStage } from '../lib';

export function FinishingImport({
	finishing,
}: {
	finishing: boolean;
}): JSX.Element {
	// Mounted while the import runs, so the note is read out when it appears.
	return (
		<Text role="status" size="xs" variant="secondary" className="empty:sr-only">
			{finishing ? COPY.finishingImport : null}
		</Text>
	);
}

export function StageDetail({
	detail,
}: {
	detail: string | null;
}): JSX.Element | null {
	if (detail === null) return null;

	return (
		<Text variant="secondary" className="break-words tabular-nums">
			{detail}
		</Text>
	);
}

type ImportStageBodyProps = {
	stage: ImportStage;
	finishing: boolean;
};

export function ImportStageBody({
	stage,
	finishing,
}: ImportStageBodyProps): JSX.Element {
	const { job } = stage;
	if (job === null) return <StageDetail detail={stage.detail} />;

	return (
		<>
			{job.status === 'SUCCEEDED' ? null : <JobProgressBar job={job} />}
			<FinishingImport finishing={finishing} />
			<JobErrorMessage job={job} />
			<JobResultSummary job={job} />
			<DownloadErrorReportButton job={job} className="self-start" />
		</>
	);
}

export function BatchProgress({
	stage,
}: {
	stage: BatchStage;
}): JSX.Element | null {
	if (stage.percent === null) return null;

	return (
		<Progress
			value={stage.percent}
			aria-label={COPY.progressLabel(stage.title)}
			aria-valuetext={stage.detail ?? undefined}
		/>
	);
}

export function BatchStageBody({ stage }: { stage: BatchStage }): JSX.Element {
	return (
		<>
			<BatchProgress stage={stage} />
			<StageDetail detail={stage.detail} />
			{stage.retriedAfterFinish ? (
				<Text size="xs" variant="secondary">
					{COPY.retriedAfterFinish}
				</Text>
			) : null}
		</>
	);
}
