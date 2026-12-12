'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useSubmitJob } from '@/entities/job';
import { useStartPipeline } from '@/entities/pipeline';
import { useCreateUploadSlip } from '@/entities/upload';

import { CLIENT_ERROR_CODES } from '@/shared/api';
import {
	API_ERROR_CODES,
	HTTP_STATUS_CODES,
	rateLimitMessage,
	ROUTING_PATH,
} from '@/shared/config';
import {
	useIdempotencyKey,
	useRetryAfterCountdown,
	useSingleFlight,
} from '@/shared/lib/hooks';
import type { Result } from '@/shared/types';

import { type UploadFailure, uploadToPresignedPost } from '../api';
import { SLIP_EXPIRY_PLAUSIBLE_MS, START_IMPORT_COPY } from '../config';
import {
	canResendSubmit,
	checkCsvFile,
	csvProblemMessage,
	isAmbiguousSubmitFailure,
	isFileReadable,
	isSameFile,
	startImportFailureMessage,
} from '../lib';
import type {
	ChooseProblem,
	ImportChoice,
	StartImportState,
	StartImportStatus,
} from './start-import-state';

// The flow shows every failure inline, beside its Try again, so the entity hooks toast none.
const HANDLED_CODES: readonly string[] = [
	...Object.values(API_ERROR_CODES),
	CLIENT_ERROR_CODES.UNKNOWN_ERROR,
];

const BUSY: ReadonlySet<StartImportStatus> = new Set([
	'requesting-slip',
	'uploading',
	'submitting',
]);

const IDLE: StartImportState = { status: 'idle', problem: null };

type Startable = Extract<StartImportState, { status: 'checked' | 'failed' }>;

type Failed = Extract<StartImportState, { status: 'failed' }>;

type AttemptBase = Pick<
	Extract<StartImportState, { status: 'submitting' }>,
	'file' | 'csv' | 'choice' | 'slipRenewed'
>;

type PendingSubmit = { base: AttemptBase; uploadKey: string };

const ACCESS_DENIED: UploadFailure = {
	kind: 'refused',
	status: HTTP_STATUS_CODES.FORBIDDEN,
	code: 'AccessDenied',
};

function mayHaveStarted(state: StartImportState): state is Failed {
	return (
		state.status === 'failed' &&
		state.step === 'submit' &&
		isAmbiguousSubmitFailure(state.error)
	);
}

function canStartFrom(state: StartImportState): state is Startable {
	if (state.status === 'checked') return true;
	return state.status === 'failed' && !mayHaveStarted(state);
}

function problemMessage(problem: ChooseProblem | null): string | null {
	if (problem === null) return null;
	return problem.kind === 'several-files'
		? START_IMPORT_COPY.severalFiles
		: csvProblemMessage(problem);
}

function failureMessage(
	state: StartImportState,
	waitSeconds: number,
): string | null {
	// Shown for as long as it blocks Start, even after another file was chosen.
	if (waitSeconds > 0) return rateLimitMessage(waitSeconds);
	if (state.status !== 'failed') return null;
	if (
		state.step !== 'upload' &&
		state.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS &&
		(state.error.retryAfterSeconds ?? 0) > 0
	) {
		return null;
	}
	return startImportFailureMessage(state);
}

export interface UseStartImportReturn {
	state: StartImportState;
	fileProblem: string | null;
	failure: string | null;
	isWaiting: boolean;
	lastStartUnsure: boolean;
	isBusy: boolean;
	canStart: boolean;
	canRetrySubmit: boolean;
	isResending: boolean;
	chooseFiles: (files: readonly File[]) => Promise<void>;
	start: (choice: ImportChoice) => Promise<void>;
	cancelUpload: () => void;
	retrySubmit: () => Promise<void>;
}

export function useStartImport(): UseStartImportReturn {
	const router = useRouter();
	const [state, setState] = useState<StartImportState>(IDLE);
	const [lastStartUnsure, setLastStartUnsure] = useState(false);
	const [isSeveralFilesRefused, setIsSeveralFilesRefused] = useState(false);
	const { createUploadSlip } = useCreateUploadSlip({
		handledCodes: HANDLED_CODES,
	});
	const { startPipeline } = useStartPipeline({ handledCodes: HANDLED_CODES });
	const { submitJob } = useSubmitJob({ handledCodes: HANDLED_CODES });
	const idempotencyKey = useIdempotencyKey();
	const {
		remaining: waitSeconds,
		isBlocked,
		start: waitOut,
	} = useRetryAfterCountdown();
	const {
		pending: runningTask,
		run: runOnce,
		isInFlight,
		isMounted,
	} = useSingleFlight<'start' | 'retry-submit'>(isBlocked);

	const run = useRef(0);
	const check = useRef(0);
	const upload = useRef<AbortController | null>(null);
	const pending = useRef<PendingSubmit | null>(null);

	const isBusy = BUSY.has(state.status);

	useEffect(
		() => () => {
			upload.current?.abort();
			// A screen React hides instead of unmounting keeps its state: a run it left mustn't stay busy.
			if (!isInFlight()) {
				setState((current) => (current.status === 'done' ? IDLE : current));
				return;
			}
			run.current += 1;
			if (pending.current !== null) setLastStartUnsure(true);
			pending.current = null;
			setState((current) =>
				'csv' in current
					? { status: 'checked', file: current.file, csv: current.csv }
					: IDLE,
			);
		},
		[isInFlight],
	);

	useEffect(() => {
		if (!isBusy) return;
		const warn = (event: BeforeUnloadEvent) => {
			event.preventDefault();
			// Browsers that predate preventDefault() here only ask when returnValue is set.
			event.returnValue = '';
		};
		window.addEventListener('beforeunload', warn);
		return () => window.removeEventListener('beforeunload', warn);
	}, [isBusy]);

	const chooseFiles = useCallback(
		async (files: readonly File[]): Promise<void> => {
			if (isInFlight() || files.length === 0) return;
			const unsure = mayHaveStarted(state) && pending.current !== null;
			// Refused over the doubtful submit, which keeps its resend and key.
			if (unsure && files.length > 1) {
				setIsSeveralFilesRefused(true);
				return;
			}
			setIsSeveralFilesRefused(false);
			// The same file again would let a new click start what Try again may only resend.
			if (unsure && isSameFile(files[0], state.file)) return;
			const id = ++check.current;
			pending.current = null;
			if (unsure) setLastStartUnsure(true);

			if (files.length > 1) {
				setState({ status: 'idle', problem: { kind: 'several-files' } });
				return;
			}

			const [file] = files;
			setState({ status: 'checking', file });
			const result = await checkCsvFile(file);
			if (!isMounted() || check.current !== id || isInFlight()) return;

			setState(
				result.ok
					? { status: 'checked', file, csv: result.csv }
					: { status: 'idle', problem: result.problem },
			);
		},
		[state, isInFlight, isMounted],
	);

	const submit = useCallback(
		async (
			base: AttemptBase,
			uploadKey: string,
			isCurrent: () => boolean,
		): Promise<void> => {
			pending.current = { base, uploadKey };
			setState({ status: 'submitting', ...base });

			const key = idempotencyKey.get();
			const result: Result<{ id: string }> =
				base.choice === 'pipeline'
					? await startPipeline({ key: uploadKey, idempotencyKey: key })
					: await submitJob({
							type: 'import.csv',
							payload: { key: uploadKey },
							idempotencyKey: key,
						});
			if (!isCurrent()) return;
			// An answered submit ends the doubt about an earlier one; a run that never submits leaves it.
			if (result.ok || !isAmbiguousSubmitFailure(result.error)) {
				setLastStartUnsure(false);
			}

			if (result.ok) {
				pending.current = null;
				idempotencyKey.reset();
				const href =
					base.choice === 'pipeline'
						? ROUTING_PATH.PIPELINE_DETAILS(result.data.id)
						: ROUTING_PATH.JOB_DETAILS(result.data.id);
				setState({ status: 'done', href, ...base });
				router.push(href);
				return;
			}

			const { error } = result;
			if (error.code === API_ERROR_CODES.IDEMPOTENCY_KEY_REUSED) {
				idempotencyKey.reset();
			}
			if (error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
				waitOut(error.retryAfterSeconds);
			}
			const canRetrySubmit = canResendSubmit(error);
			if (!canRetrySubmit) pending.current = null;
			setState({
				status: 'failed',
				step: 'submit',
				error,
				canRetrySubmit,
				...base,
			});
		},
		[idempotencyKey, startPipeline, submitJob, router, waitOut],
	);

	const start = useCallback(
		async (choice: ImportChoice): Promise<void> => {
			if (!canStartFrom(state)) return;
			const { file, csv } = state;

			await runOnce('start', async () => {
				const id = ++run.current;
				const isCurrent = () => isMounted() && run.current === id;
				const controller = new AbortController();
				upload.current = controller;
				pending.current = null;
				idempotencyKey.reset();

				let base: AttemptBase = { file, csv, choice, slipRenewed: false };

				try {
					setState({ status: 'requesting-slip', ...base });
					// Saved over, moved or deleted since its check, it would fail at S3 as a network error after spending a slip.
					const isReadable = await isFileReadable(file);
					if (!isCurrent()) return;
					if (!isReadable) {
						setState({ status: 'idle', problem: { kind: 'unreadable' } });
						return;
					}

					for (;;) {
						const askedAt = performance.now();
						const slip = await createUploadSlip();
						if (!isCurrent()) return;

						if (!slip.ok) {
							if (slip.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
								waitOut(slip.error.retryAfterSeconds);
							}
							setState({
								status: 'failed',
								step: 'slip',
								error: slip.error,
								canRetrySubmit: false,
								...base,
							});
							return;
						}
						if (file.size > slip.data.maxBytes) {
							setState({
								status: 'failed',
								step: 'upload',
								error: { kind: 'too-large' },
								canRetrySubmit: false,
								...base,
							});
							return;
						}

						setState({ status: 'uploading', percent: 0, ...base });
						const slipAge = performance.now() - askedAt;
						const sent = await uploadToPresignedPost(slip.data, file, {
							signal: controller.signal,
							onProgress: (percent) => {
								if (!isCurrent()) return;
								// Most progress events repeat the whole percent: the same state skips the render.
								setState((current) =>
									current.status === 'uploading' && current.percent !== percent
										? { ...current, percent }
										: current,
								);
							},
						});
						if (!isCurrent()) return;

						if (sent.ok) {
							await submit(base, slip.data.key, isCurrent);
							return;
						}
						// S3 says AccessDenied for any policy refusal, so a young slip's is a refusal, not expiry.
						const failure =
							sent.failure.kind === 'expired' &&
							slipAge < SLIP_EXPIRY_PLAUSIBLE_MS
								? ACCESS_DENIED
								: sent.failure;
						if (failure.kind === 'expired' && !base.slipRenewed) {
							base = { ...base, slipRenewed: true };
							setState({ status: 'requesting-slip', ...base });
							continue;
						}
						setState({
							status: 'failed',
							step: 'upload',
							error: failure,
							canRetrySubmit: false,
							...base,
						});
						return;
					}
				} finally {
					if (upload.current === controller) upload.current = null;
				}
			});
		},
		[
			state,
			runOnce,
			isMounted,
			idempotencyKey,
			createUploadSlip,
			waitOut,
			submit,
		],
	);

	// No timeout: a slow upload that still moves must not be cut, so a stalled one is the user's to stop.
	const cancelUpload = useCallback((): void => {
		if (state.status === 'uploading') upload.current?.abort();
	}, [state.status]);

	const retrySubmit = useCallback(async (): Promise<void> => {
		const resend = pending.current;
		if (resend === null || state.status !== 'failed' || !state.canRetrySubmit) {
			return;
		}

		await runOnce('retry-submit', async () => {
			setIsSeveralFilesRefused(false);
			const id = ++run.current;
			const isCurrent = () => isMounted() && run.current === id;
			await submit(resend.base, resend.uploadKey, isCurrent);
		});
	}, [state, runOnce, isMounted, submit]);

	return {
		state,
		fileProblem:
			isSeveralFilesRefused && mayHaveStarted(state)
				? START_IMPORT_COPY.severalFiles
				: state.status === 'idle'
					? problemMessage(state.problem)
					: null,
		failure: failureMessage(state, waitSeconds),
		isWaiting: isBlocked,
		lastStartUnsure,
		isBusy,
		canStart: !isBlocked && canStartFrom(state),
		canRetrySubmit:
			!isBlocked && state.status === 'failed' && state.canRetrySubmit,
		isResending: runningTask === 'retry-submit',
		chooseFiles,
		start,
		cancelUpload,
		retrySubmit,
	};
}
