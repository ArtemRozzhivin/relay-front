import type {
	DeadLetterCounts,
	DeadLetterErrorCode,
	Job,
	JobError,
	JobErrorCode,
	JobModelUsage,
	JobOfType,
	JobPayloadByType,
	JobProgress,
	JobResultByType,
	JobStatus,
	JobType,
	JobUpdatedEvent,
} from '@/entities/job';

import { fakeUuid, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';
import { pipelineSummary } from './pipeline';

type CommonJobFields = Omit<JobOfType<'MOCK'>, 'type' | 'payload' | 'result'>;

export type JobFixture<TType extends JobType> = Partial<CommonJobFields> & {
	type?: TType;
	payload?: JobPayloadByType[TType];
	result?: JobResultByType[TType] | null;
};

type Context = { userId: string; pipelineId: string | null };

const SKUS = ['SKU-001', 'SKU-002', 'SKU-003'];

const NO_MODEL_USAGE: JobModelUsage = {
	tokensIn: 0,
	tokensOut: 0,
	estimatedCostUsd: 0,
};

const PAYLOADS: {
	[T in JobType]: (context: Context) => JobPayloadByType[T];
} = {
	MOCK: () => ({ steps: 3, durationMs: 10, failureRate: 0 }),
	CHARGE: () => ({ amountCents: 1999, reference: 'order-1001', delayMs: 0 }),
	'import.csv': ({ userId }) => ({
		key: `uploads/${userId}/${fakeUuid()}.csv`,
	}),
	'image.process': () => ({ skus: [...SKUS] }),
	'ai.enrich': () => ({ skus: [...SKUS] }),
	'pipeline.finalize': ({ pipelineId }) => ({
		pipelineId: pipelineId ?? fakeUuid(),
	}),
};

const RESULTS: {
	[T in JobType]: (context: Context) => JobResultByType[T];
} = {
	MOCK: () => ({ sleptMs: 30 }),
	CHARGE: () => ({ charged: 1999, reference: 'order-1001' }),
	'import.csv': () => ({
		rows: 120,
		imported: 118,
		invalid: 2,
		invalidSamples: [
			{ line: 14, reason: 'price: Expected a number' },
			{ line: 87, reason: 'sku: Required' },
		],
	}),
	'image.process': () => ({
		requested: 3,
		processed: 3,
		failed: 0,
		superseded: 0,
		alreadyReady: 0,
		withoutImage: 0,
		notFound: [],
	}),
	'ai.enrich': () => ({
		requested: 3,
		enriched: 3,
		failed: 0,
		superseded: 0,
		alreadyReady: 0,
		notFound: [],
	}),
	'pipeline.finalize': ({ pipelineId }) => ({
		pipelineId: pipelineId ?? fakeUuid(),
		status: 'COMPLETED',
		summary: pipelineSummary('COMPLETED'),
	}),
};

const PROGRESS: { [T in JobType]: (done: boolean) => JobProgress | null } = {
	MOCK: (done) => ({ processed: done ? 3 : 1, total: 3 }),
	CHARGE: () => null,
	'import.csv': (done) => ({ processed: done ? 120 : 60 }),
	'image.process': (done) => ({ processed: done ? 3 : 1, total: 3 }),
	'ai.enrich': (done) => ({ processed: done ? 3 : 1, total: 3 }),
	'pipeline.finalize': () => null,
};

const PIPELINE_KEY_SUFFIX: { [T in JobType]: string } = {
	MOCK: 'mock',
	CHARGE: 'charge',
	'import.csv': 'import',
	'image.process': 'images:1',
	'ai.enrich': 'enrich:1',
	'pipeline.finalize': 'finalize',
};

const ERROR_MESSAGES: { [C in JobErrorCode]: string } = {
	ATTEMPT_FAILED: 'Timed out',
	TERMINAL_FAILURE: 'The file is not a valid CSV',
	ATTEMPTS_EXHAUSTED: 'Mock job failed on purpose',
	DELIVERY_ABANDONED: 'job stalled more than allowable limit',
};

export function jobError(
	code: JobErrorCode,
	overrides: Partial<JobError> = {},
): JobError {
	const base: JobError =
		code === 'DELIVERY_ABANDONED'
			? { code, message: ERROR_MESSAGES[code] }
			: { code, attempt: 1, message: ERROR_MESSAGES[code] };
	return { ...base, ...overrides };
}

function timesFor(status: JobStatus) {
	switch (status) {
		case 'QUEUED':
			return {
				startedAt: null,
				finishedAt: null,
				updatedAt: FIXTURE_TIMES.created,
			};
		case 'RUNNING':
			return {
				startedAt: FIXTURE_TIMES.started,
				finishedAt: null,
				updatedAt: FIXTURE_TIMES.progressed,
			};
		case 'CANCELLED':
			return {
				startedAt: null,
				finishedAt: FIXTURE_TIMES.finished,
				updatedAt: FIXTURE_TIMES.finished,
			};
		default:
			return {
				startedAt: FIXTURE_TIMES.started,
				finishedAt: FIXTURE_TIMES.finished,
				updatedAt: FIXTURE_TIMES.finished,
			};
	}
}

export function job<TType extends JobType = 'MOCK'>(
	fixture: JobFixture<TType> = {},
): JobOfType<TType> {
	const type = (fixture.type ?? 'MOCK') as TType;
	const status = fixture.status ?? 'QUEUED';
	const maxAttempts = fixture.maxAttempts ?? 5;
	const userId = fixture.userId ?? FIXTURE_USER_ID;
	const pipelineId =
		fixture.pipelineId === undefined
			? type === 'pipeline.finalize'
				? fakeUuid()
				: null
			: fixture.pipelineId;
	const context: Context = { userId, pipelineId };
	const succeeded = status === 'SUCCEEDED';

	const attempts =
		status === 'QUEUED' || status === 'CANCELLED'
			? 0
			: status === 'DEAD_LETTERED'
				? maxAttempts
				: 1;

	const built = {
		id: fakeUuid(),
		userId,
		type,
		payload: PAYLOADS[type](context),
		status,
		attempts,
		maxAttempts,
		idempotencyKey:
			pipelineId === null
				? fakeUuid()
				: `pipeline:${pipelineId}:${PIPELINE_KEY_SUFFIX[type]}`,
		result: succeeded ? RESULTS[type](context) : null,
		error:
			status === 'DEAD_LETTERED'
				? jobError('ATTEMPTS_EXHAUSTED', { attempt: maxAttempts })
				: null,
		progress:
			status === 'QUEUED' || status === 'CANCELLED'
				? null
				: PROGRESS[type](succeeded),
		cancelRequested: false,
		effectCommitted: succeeded && type === 'CHARGE',
		correlationId: fakeUuid(),
		createdAt: FIXTURE_TIMES.created,
		...timesFor(status),
		pipelineId,
		modelUsage:
			succeeded && type === 'ai.enrich'
				? { tokensIn: 1840, tokensOut: 420, estimatedCostUsd: 0.0012 }
				: NO_MODEL_USAGE,
		...fixture,
	};

	// TypeScript can't follow a generic TType through the per-type tables into the union.
	return built as unknown as JobOfType<TType>;
}

export function jobOfEachType(status: JobStatus = 'QUEUED'): Job[] {
	return [
		job({ type: 'MOCK', status }),
		job({ type: 'CHARGE', status }),
		job({ type: 'import.csv', status }),
		job({ type: 'image.process', status }),
		job({ type: 'ai.enrich', status }),
		job({ type: 'pipeline.finalize', status }),
	];
}

export function jobInEachStatus(): Job[] {
	return (
		['QUEUED', 'RUNNING', 'SUCCEEDED', 'DEAD_LETTERED', 'CANCELLED'] as const
	).map((status) => job({ status }));
}

export function submittedJob<TType extends JobType = 'MOCK'>(
	fixture: JobFixture<TType> & { replayed?: boolean } = {},
): JobOfType<TType> & { replayed: boolean } {
	const { replayed = false, ...rest } = fixture;
	return { ...job<TType>(rest as JobFixture<TType>), replayed };
}

export function jobUpdatedEvent(
	from: Job,
	overrides: Partial<JobUpdatedEvent> = {},
): JobUpdatedEvent {
	const event: JobUpdatedEvent = {
		id: from.id,
		status: from.status,
		attempts: from.attempts,
		updatedAt: from.updatedAt,
	};
	if (from.result !== null) event.result = from.result;
	if (from.error !== null) event.error = from.error;
	if (from.progress !== null) event.progress = from.progress;
	if (from.cancelRequested) event.cancelRequested = true;

	return { ...event, ...overrides };
}

// Relay answers its own clock less how long a dead letter can take to commit.
export const SETTLE_MS = 8_000;

export function deadLetterCounts(
	byErrorCode: Partial<Record<DeadLetterErrorCode, number>> = {},
	settledBefore = new Date(Date.now() - SETTLE_MS).toISOString(),
): DeadLetterCounts {
	const counts: Record<DeadLetterErrorCode, number> = {
		TERMINAL_FAILURE: 0,
		ATTEMPTS_EXHAUSTED: 0,
		DELIVERY_ABANDONED: 0,
		...byErrorCode,
	};
	const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
	return { total, byErrorCode: counts, settledBefore };
}
