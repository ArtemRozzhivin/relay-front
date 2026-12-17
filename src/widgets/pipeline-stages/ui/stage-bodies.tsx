'use client';

import type { JSX } from 'react';

import { DownloadErrorReportButton } from '@/features/download-error-report';

import {
	JobErrorMessage,
	JobProgressBar,
	JobResultSummary,
} from '@/entities/job';

import { FactListSkeleton, Progress, Skeleton, Text } from '@/shared/ui';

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

const IMPORT_RESULT_FACTS = 3;

// Sized like the body the import's status will bring, so the stages below stay put when it loads.
function ImportStagePlaceholder({
	stage,
	summaryInvalidRows,
}: {
	stage: ImportStage;
	summaryInvalidRows: number | null;
}): JSX.Element | null {
	switch (stage.state) {
		case 'running':
			return (
				<div aria-hidden="true" className="flex flex-col gap-1">
					<Skeleton className="h-1 w-full" />
					<Skeleton className="h-4 w-24" />
				</div>
			);
		case 'done':
			return (
				<div aria-hidden="true" className="flex flex-col gap-3">
					<div className="flex flex-col gap-4">
						<FactListSkeleton count={IMPORT_RESULT_FACTS} />
						{summaryInvalidRows === 0 ? null : (
							<Skeleton className="h-5 w-32" />
						)}
					</div>
					{summaryInvalidRows === 0 ? null : <Skeleton className="h-9 w-52" />}
				</div>
			);
		case 'failed':
			return (
				<div aria-hidden="true" className="flex flex-col gap-1">
					<Skeleton className="h-5 w-48" />
					<Skeleton className="h-5 w-full" />
					<Skeleton className="h-5 w-2/3" />
				</div>
			);
		case 'cancelled':
			return <Skeleton aria-hidden="true" className="h-4 w-40" />;
		default:
			return null;
	}
}

type ImportStageBodyProps = {
	stage: ImportStage;
	finishing: boolean;
	loading: boolean;
	summaryInvalidRows: number | null;
};

export function ImportStageBody({
	stage,
	finishing,
	loading,
	summaryInvalidRows,
}: ImportStageBodyProps): JSX.Element | null {
	const { job } = stage;
	if (job === null) {
		return loading ? (
			<ImportStagePlaceholder
				stage={stage}
				summaryInvalidRows={summaryInvalidRows}
			/>
		) : (
			<StageDetail detail={stage.detail} />
		);
	}

	return (
		<>
			{job.status === 'SUCCEEDED' ? null : <JobProgressBar job={job} />}
			<FinishingImport finishing={finishing} />
			<JobErrorMessage job={job} />
			{/* Collapsed: up to 10 rows appearing would push the batch stages and their Retry buttons. */}
			<JobResultSummary job={job} collapseSamples />
			<DownloadErrorReportButton job={job} className="self-start" />
		</>
	);
}

export function BatchProgress({
	stage,
}: {
	stage: BatchStage;
}): JSX.Element | null {
	// A running stage without a percent has no total yet: its bar sweeps rather than disappearing.
	if (stage.percent === null && stage.state !== 'running') return null;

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
			{stage.note === null ? null : (
				<Text size="xs" variant="secondary">
					{stage.note}
				</Text>
			)}
			{stage.retriedAfterFinish ? (
				<Text size="xs" variant="secondary">
					{COPY.retriedAfterFinish}
				</Text>
			) : null}
		</>
	);
}
