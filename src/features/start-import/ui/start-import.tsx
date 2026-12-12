'use client';

import { type JSX, type MouseEvent, useId } from 'react';

import {
	API_ERROR_CODES,
	RATE_LIMIT_OVER_MESSAGE,
	ROUTING_PATH,
} from '@/shared/config';
import { cn } from '@/shared/lib';
import { Button, Progress, StatusAnnouncer, Text, TextLink } from '@/shared/ui';

import { checkedStatus, START_IMPORT_COPY } from '../config';
import {
	type ImportChoice,
	type StartImportState,
	useStartImport,
} from '../model';
import { CsvDropZone } from './csv-drop-zone';
import { CsvPreview } from './csv-preview';

type StartImportProps = {
	runningPipelineId?: string | null;
	className?: string;
};

function statusLine(
	state: StartImportState,
	isPipelineHeld: boolean,
): string | null {
	switch (state.status) {
		case 'checking':
			return START_IMPORT_COPY.checking;
		case 'checked':
			return checkedStatus(state.file.name, isPipelineHeld);
		case 'requesting-slip':
			return START_IMPORT_COPY.requestingSlip;
		case 'uploading':
			return START_IMPORT_COPY.uploading;
		case 'submitting':
			return START_IMPORT_COPY.submitting;
		case 'done':
			return START_IMPORT_COPY.done;
		default:
			return null;
	}
}

function RunningPipelineLink({ id }: { id: string }): JSX.Element {
	return (
		<TextLink href={ROUTING_PATH.PIPELINE_DETAILS(id)}>
			{START_IMPORT_COPY.openRunningPipeline}
		</TextLink>
	);
}

export function StartImport({
	runningPipelineId = null,
	className,
}: StartImportProps): JSX.Element {
	const {
		state,
		fileProblem,
		failure,
		isWaiting,
		lastStartUnsure,
		isBusy,
		canStart,
		canRetrySubmit,
		chooseFiles,
		start,
		retrySubmit,
	} = useStartImport();
	const runningHintId = useId();
	const checked = 'csv' in state ? state : null;
	const slipRenewed = 'slipRenewed' in state && state.slipRenewed;
	const status = statusLine(state, runningPipelineId !== null);
	const refusedForRunningPipeline =
		state.status === 'failed' &&
		state.step === 'submit' &&
		state.error.code === API_ERROR_CODES.TOO_MANY_RUNNING_PIPELINES;

	// The second click of a double click can land after a fast failure has enabled the button again.
	const startOnce =
		(choice: ImportChoice) => (event: MouseEvent<HTMLButtonElement>) => {
			if (event.detail <= 1) void start(choice);
		};

	return (
		<div className={cn('flex flex-col gap-6', className)}>
			<CsvDropZone
				disabled={isBusy || state.status === 'done'}
				fileName={'file' in state ? state.file.name : null}
				problem={fileProblem}
				onFiles={(files) => void chooseFiles(files)}
			/>

			{checked ? (
				<CsvPreview fileName={checked.file.name} csv={checked.csv} />
			) : null}

			<div className="flex flex-col gap-2">
				{lastStartUnsure ? (
					<Text
						role="alert"
						className="rounded-md border border-border bg-muted px-3 py-2"
					>
						{START_IMPORT_COPY.lastStartUnsure}{' '}
						<TextLink href={ROUTING_PATH.JOBS}>
							{START_IMPORT_COPY.jobs}
						</TextLink>{' '}
						{START_IMPORT_COPY.lastStartUnsureEnd}
					</Text>
				) : null}
				<div className="flex flex-wrap gap-3">
					<Button
						type="button"
						disabled={!canStart || runningPipelineId !== null}
						aria-describedby={runningPipelineId ? runningHintId : undefined}
						onClick={startOnce('pipeline')}
					>
						{START_IMPORT_COPY.importAndEnrich}
					</Button>
					<Button
						type="button"
						variant="outline"
						disabled={!canStart}
						onClick={startOnce('import-only')}
					>
						{START_IMPORT_COPY.importOnly}
					</Button>
				</div>
				<Text size="sm" variant="secondary">
					{START_IMPORT_COPY.choices}
				</Text>
				{runningPipelineId ? (
					<Text id={runningHintId} size="sm">
						{START_IMPORT_COPY.pipelineRunning}{' '}
						<RunningPipelineLink id={runningPipelineId} />
					</Text>
				) : null}
			</div>

			<div role="status" className="flex flex-col gap-2 empty:sr-only">
				{slipRenewed ? (
					<Text size="sm">{START_IMPORT_COPY.slipRenewed}</Text>
				) : null}
				{status ? <Text variant="secondary">{status}</Text> : null}
			</div>

			{state.status === 'uploading' ? (
				<div className="flex items-center gap-3">
					<Progress
						value={state.percent}
						aria-label={START_IMPORT_COPY.uploadProgress}
					/>
					<Text as="span" size="sm" variant="secondary" aria-hidden>
						{state.percent}%
					</Text>
				</div>
			) : null}

			{failure ? (
				<Text role="alert" className="text-destructive-text">
					{isWaiting ? (
						// Announced once when it appears, not on every tick of the countdown.
						<span aria-live="off">{failure}</span>
					) : (
						failure
					)}
					{refusedForRunningPipeline && runningPipelineId ? (
						<>
							{' '}
							<RunningPipelineLink id={runningPipelineId} />
						</>
					) : null}
				</Text>
			) : null}

			{state.status === 'failed' && state.canRetrySubmit ? (
				<Button
					type="button"
					variant="outline"
					className="self-start"
					disabled={!canRetrySubmit}
					onClick={(event) => {
						if (event.detail <= 1) void retrySubmit();
					}}
				>
					{START_IMPORT_COPY.tryAgain}
				</Button>
			) : null}
			<StatusAnnouncer message={isWaiting ? '' : RATE_LIMIT_OVER_MESSAGE} />
		</div>
	);
}
