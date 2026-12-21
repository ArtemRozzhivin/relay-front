import type { CountNoun } from '@/shared/lib';
import type { BadgeTone } from '@/shared/ui';

import type { DeadLetterErrorCode } from '../model/job-error-code';
import type { JobStatus } from '../model/job-status';
import type { JobType } from '../model/job-type';

export const JOB_TYPE_LABELS: Record<JobType, string> = {
	MOCK: 'Mock job',
	CHARGE: 'Charge',
	'import.csv': 'Import',
	'image.process': 'Images',
	'ai.enrich': 'AI enrichment',
	'pipeline.finalize': 'Summary',
};

export const JOB_DISPLAY_STATES = [
	'waiting',
	'retrying',
	'running',
	'stopping',
	'done',
	'failed',
	'cancelled',
] as const;

export type JobDisplayState = (typeof JOB_DISPLAY_STATES)[number];

export const JOB_DISPLAY_STATE_LABELS: Record<JobDisplayState, string> = {
	waiting: 'Waiting',
	retrying: 'Retrying',
	running: 'Running',
	stopping: 'Stopping…',
	done: 'Done',
	failed: 'Failed',
	cancelled: 'Cancelled',
};

export const JOB_DISPLAY_STATE_TONES: Record<JobDisplayState, BadgeTone> = {
	waiting: 'waiting',
	retrying: 'retrying',
	running: 'running',
	stopping: 'cancelled',
	done: 'done',
	failed: 'failed',
	cancelled: 'cancelled',
};

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
	QUEUED: JOB_DISPLAY_STATE_LABELS.waiting,
	RUNNING: JOB_DISPLAY_STATE_LABELS.running,
	SUCCEEDED: JOB_DISPLAY_STATE_LABELS.done,
	DEAD_LETTERED: JOB_DISPLAY_STATE_LABELS.failed,
	CANCELLED: JOB_DISPLAY_STATE_LABELS.cancelled,
};

export const DEAD_LETTER_REASON_LABELS: Record<DeadLetterErrorCode, string> = {
	TERMINAL_FAILURE: "Can't be fixed by retrying",
	ATTEMPTS_EXHAUSTED: 'Gave up after retries',
	DELIVERY_ABANDONED: 'Workers lost it',
};

export const DEAD_LETTER_REASON_MEANINGS: Record<DeadLetterErrorCode, string> =
	{
		TERMINAL_FAILURE: "Retrying can't fix this. Fix the input first.",
		ATTEMPTS_EXHAUSTED:
			'Every attempt failed on something temporary. Retry it later.',
		DELIVERY_ABANDONED:
			'The workers kept stopping while holding it, so the queue stopped trying. Part of the work may be done.',
	};

export const IMPORT_MOSTLY_INVALID_HINT =
	'Most of the first rows are invalid: this is probably the wrong file.';

const CHARGE_REFERENCE_LABEL = 'Charge reference';

export const JOB_PAYLOAD_LABELS = {
	steps: 'Steps',
	durationMs: 'Duration',
	failureRate: 'Failure rate',
	amountCents: 'Amount',
	reference: CHARGE_REFERENCE_LABEL,
	delayMs: 'Delay',
	key: 'File key',
	skus: 'SKUs',
	pipelineId: 'Pipeline',
} as const;

export const JOB_RESULT_LABELS = {
	rows: 'Rows read',
	imported: 'Imported',
	invalid: 'Invalid rows',
	requested: 'Requested',
	enriched: 'Enriched',
	processed: 'Processed',
	failed: 'Failed',
	superseded: 'Superseded',
	alreadyReady: 'Already done',
	withoutImage: 'Without image',
	sleptMs: 'Slept',
	charged: 'Charged',
	reference: CHARGE_REFERENCE_LABEL,
} as const;

export const JOB_RESULT_COPY = {
	invalidSamples: 'Sample bad rows',
	invalidSamplesHint:
		'Line numbers count the header as line 1, as a spreadsheet does.',
	line: 'Line',
	reason: 'Reason',
	notFound: 'SKUs not found',
	deduplicated:
		'Deduplicated: a retry found this payment already made, so it was charged exactly once.',
	pipelineSummary: 'This step writes the pipeline’s summary.',
	viewPipeline: 'View pipeline',
} as const;

export const JOB_PROGRESS_LABEL = 'Progress';

export const JOB_PROGRESS_COPY = {
	stoppedAt: (amount: string): string => `Stopped at ${amount}`,
	processed: 'processed',
} as const;

export const ROWS_READ_NOUN: CountNoun = {
	one: 'row read',
	other: 'rows read',
};
