'use client';

import { type JSX, type MouseEvent, type ReactNode, useId } from 'react';
import { CircleCheck, LoaderCircle } from 'lucide-react';

import {
	API_ERROR_CODES,
	RATE_LIMIT_OVER_MESSAGE,
	ROUTING_PATH,
} from '@/shared/config';
import { cn } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';
import {
	Button,
	Notice,
	Panel,
	Progress,
	StatusAnnouncer,
	Text,
	TextLink,
} from '@/shared/ui';

import {
	checkedStatus,
	PREVIEW_BYTES,
	rowsPastLimitNote,
	START_IMPORT_COPY,
} from '../config';
import {
	type ImportChoice,
	type StartImportState,
	useStartImport,
} from '../model';
import { CsvDropZone } from './csv-drop-zone';
import { CsvPreview } from './csv-preview';

export type StoreCapacity = { products: number; limit: number };

type StartImportProps = {
	header?: ReactNode;
	runningPipelineId?: string | null;
	storeCapacity?: StoreCapacity | null;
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

function StatusIcon({ state }: { state: StartImportState }): JSX.Element {
	return state.status === 'checked' ? (
		<CircleCheck aria-hidden className="size-4 shrink-0 text-success-text" />
	) : (
		<LoaderCircle
			aria-hidden
			className="size-4 shrink-0 text-signal-text motion-safe:animate-spin"
		/>
	);
}

function RunningPipelineLink({ id }: { id: string }): JSX.Element {
	return (
		<TextLink href={ROUTING_PATH.PIPELINE_DETAILS(id)}>
			{START_IMPORT_COPY.openRunningPipeline}
		</TextLink>
	);
}

export function StartImport({
	header,
	runningPipelineId = null,
	storeCapacity = null,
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
		isResending,
		chooseFiles,
		start,
		cancelUpload,
		retrySubmit,
	} = useStartImport();
	const runningHintId = useId();
	const rowsHintId = useId();
	const rescueFocus = useFocusRescue<HTMLButtonElement>();
	const isPipelineHeld = runningPipelineId !== null;
	const checked = 'csv' in state ? state : null;
	const slipRenewed = 'slipRenewed' in state && state.slipRenewed;
	const status = statusLine(state, isPipelineHeld);
	// "May": a row whose sku is already in the store updates it and takes no room.
	const mayNotFit =
		checked !== null &&
		checked.csv.estimatedRows !== null &&
		storeCapacity !== null &&
		storeCapacity.products + checked.csv.estimatedRows > storeCapacity.limit;
	const describedBy = (...ids: (string | false)[]) =>
		ids.filter(Boolean).join(' ') || undefined;
	const wasCancelled =
		state.status === 'failed' &&
		state.step === 'upload' &&
		state.error.kind === 'aborted';
	const refusedForRunningPipeline =
		state.status === 'failed' &&
		state.step === 'submit' &&
		state.error.code === API_ERROR_CODES.TOO_MANY_RUNNING_PIPELINES;

	const startOnce =
		(choice: ImportChoice, isOff: boolean) =>
		(event: MouseEvent<HTMLButtonElement>) => {
			// The second click of a double click can land after a fast failure has made the button usable again.
			if (isOff || event.detail > 1) return;
			void start(choice);
		};

	return (
		<Panel className={className}>
			{header ? (
				<div className="border-b border-border px-4 py-2.5">{header}</div>
			) : null}
			<div className="flex flex-col gap-4 p-4">
				<CsvDropZone
					disabled={isBusy || state.status === 'done'}
					fileName={'file' in state ? state.file.name : null}
					problem={fileProblem}
					onFiles={(files) => void chooseFiles(files)}
				/>
				{mayNotFit ? (
					<Notice id={rowsHintId}>
						{rowsPastLimitNote(storeCapacity.limit)}
					</Notice>
				) : null}
				{lastStartUnsure ? (
					<Notice role="alert">
						{START_IMPORT_COPY.lastStartUnsure}{' '}
						<TextLink href={ROUTING_PATH.JOBS}>
							{START_IMPORT_COPY.jobs}
						</TextLink>{' '}
						{START_IMPORT_COPY.lastStartUnsureEnd}
					</Notice>
				) : null}
				<div className="flex flex-col gap-2">
					{/* aria-disabled, not disabled: the pressed button keeps focus through the run and any wait. */}
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							aria-disabled={!canStart || isPipelineHeld}
							aria-describedby={describedBy(
								isPipelineHeld && runningHintId,
								mayNotFit && rowsHintId,
							)}
							onClick={startOnce('pipeline', !canStart || isPipelineHeld)}
						>
							{START_IMPORT_COPY.importAndEnrich}
						</Button>
						<Button
							type="button"
							variant="outline"
							aria-disabled={!canStart}
							aria-describedby={describedBy(mayNotFit && rowsHintId)}
							onClick={startOnce('import-only', !canStart)}
						>
							{START_IMPORT_COPY.importOnly}
						</Button>
					</div>
					{/* The hint covers the choices line, which keeps its space: a late lookup mustn't move the rules. */}
					<div className="grid max-w-3xl">
						<Text
							size="xs"
							variant="secondary"
							aria-hidden={isPipelineHeld || undefined}
							className={cn(
								'col-start-1 row-start-1',
								isPipelineHeld && 'invisible',
							)}
						>
							{START_IMPORT_COPY.choices}
						</Text>
						{runningPipelineId ? (
							<Text
								id={runningHintId}
								size="xs"
								className="col-start-1 row-start-1"
							>
								{START_IMPORT_COPY.pipelineRunning}{' '}
								<RunningPipelineLink id={runningPipelineId} />
							</Text>
						) : null}
					</div>
				</div>

				<div role="status" className="flex flex-col gap-2 empty:sr-only">
					{slipRenewed ? (
						<Text size="sm">{START_IMPORT_COPY.slipRenewed}</Text>
					) : null}
					{status ? (
						<Text className="flex items-start gap-2">
							<StatusIcon state={state} />
							<span className="min-w-0 wrap-break-word">{status}</span>
						</Text>
					) : null}
				</div>

				{state.status === 'uploading' ? (
					<div className="-mt-2 flex items-center gap-3">
						<Progress
							value={state.percent}
							tone="signal"
							aria-label={START_IMPORT_COPY.uploadProgress}
						/>
						<Text
							as="span"
							size="xs"
							variant="secondary"
							className="w-9 shrink-0 text-right tabular-nums"
							aria-hidden
						>
							{state.percent}%
						</Text>
						<Button
							ref={rescueFocus}
							type="button"
							variant="outline"
							color="secondary"
							size="sm"
							onClick={cancelUpload}
						>
							{START_IMPORT_COPY.cancelUpload}
						</Button>
					</div>
				) : null}

				{failure ? (
					<Notice role="alert" tone={wasCancelled ? 'muted' : 'destructive'}>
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
					</Notice>
				) : null}

				{/* Kept through its own resend, so focus stays on it; the rescue covers an answer that removes it. */}
				{(state.status === 'failed' && state.canRetrySubmit) || isResending ? (
					<Button
						ref={rescueFocus}
						type="button"
						variant="outline"
						className="self-start"
						aria-disabled={!canRetrySubmit}
						aria-busy={isResending}
						onClick={(event) => {
							if (!canRetrySubmit || event.detail > 1) return;
							void retrySubmit();
						}}
					>
						{START_IMPORT_COPY.tryAgain}
					</Button>
				) : null}
			</div>

			{checked ? (
				<CsvPreview
					fileName={checked.file.name}
					csv={checked.csv}
					rowsAreEstimated={checked.file.size > PREVIEW_BYTES}
				/>
			) : null}
			<StatusAnnouncer message={isWaiting ? '' : RATE_LIMIT_OVER_MESSAGE} />
		</Panel>
	);
}
