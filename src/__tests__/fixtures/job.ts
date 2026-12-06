// Job fixtures, shaped like the API's answers captured at F0.6 (`GET /jobs`,
// `POST /jobs`, a dead-lettered `GET /jobs/:id`): every field present, in the
// API's order, `null` where the API sends `null`. Types only from the entity,
// so loading this file loads no app code.
import type {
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

/** Every field but `type`, `payload` and `result`, which depend on `type`. */
type CommonJobFields = Omit<JobOfType<'MOCK'>, 'type' | 'payload' | 'result'>;

/**
 * What a test may set on a job: any field, with `payload` and `result`
 * narrowed by `type`. Everything left out follows `type` and `status`.
 */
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

// The payload as stored, the submit defaults filled in.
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

// What each handler returns on `SUCCEEDED`.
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
		summary: {
			import: { rows: 120, imported: 118, invalid: 2 },
			enrich: { batches: 6, failedBatches: 0, enriched: 118, failed: 0 },
			images: { batches: 3, failedBatches: 0, processed: 118, failed: 0 },
		},
	}),
};

// `import.csv` reads a stream: no `total` (`JobProgress`). CHARGE and the
// summary job report none.
const PROGRESS: { [T in JobType]: (done: boolean) => JobProgress | null } = {
	MOCK: (done) => ({ processed: done ? 3 : 1, total: 3 }),
	CHARGE: () => null,
	'import.csv': (done) => ({ processed: done ? 120 : 60 }),
	'image.process': (done) => ({ processed: done ? 3 : 1, total: 3 }),
	'ai.enrich': (done) => ({ processed: done ? 3 : 1, total: 3 }),
	'pipeline.finalize': () => null,
};

// The `<suffix>` of a pipeline's own idempotency key, `pipeline:<id>:<suffix>`.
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

/**
 * A job's `error` for `code`, as the API writes it: `attempt` on every code
 * but `DELIVERY_ABANDONED`.
 *
 * @param code - `ATTEMPT_FAILED` (a retry is coming), or a dead-letter code.
 * @param overrides - Any field, e.g. `{ reason: 'IMPORT_MOSTLY_INVALID' }`.
 */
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
			// Cancelled while it waited: it never started.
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

/**
 * A job as `GET /jobs/:id` and the lists answer it. `type` defaults to
 * `MOCK`, `status` to `QUEUED`; the rest follows them the way the API does:
 *
 * - `QUEUED`: never started, `attempts` 0. `RUNNING`: one start, progress
 *   part way. `SUCCEEDED`: the type's `result`, full progress, `finishedAt`.
 *   `DEAD_LETTERED`: `attempts === maxAttempts`, an `ATTEMPTS_EXHAUSTED`
 *   error. `CANCELLED`: cancelled while queued, `finishedAt` set.
 * - `pipeline.finalize` belongs to a pipeline; any job given a `pipelineId`
 *   gets a pipeline's idempotency key (`pipeline:<id>:<stage>`).
 * - A succeeded `CHARGE` has `effectCommitted`; a succeeded `ai.enrich` has
 *   model usage.
 *
 * A fresh UUID per call for `id`, `correlationId` and the idempotency key.
 * For a retrying job: `job({ status: 'QUEUED', attempts: 1, error: jobError('ATTEMPT_FAILED') })`.
 *
 * @param fixture - `type`, `status` and any field to set; set fields win.
 * @returns A `JobOfType<type>`: `payload` and `result` narrowed.
 */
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

	const job = {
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

	// The tables above are typed per `type`; TypeScript can't follow a generic
	// `TType` through them into the union, hence the cast.
	return job as unknown as JobOfType<TType>;
}

/**
 * One job of each type, all in `status`: for a list or a table that must show
 * every type.
 */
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

/**
 * One `MOCK` job in each status, `QUEUED` to `CANCELLED`: for badges and
 * allowed actions.
 */
export function jobInEachStatus(): Job[] {
	return (
		['QUEUED', 'RUNNING', 'SUCCEEDED', 'DEAD_LETTERED', 'CANCELLED'] as const
	).map((status) => job({ status }));
}

/**
 * `POST /jobs`'s answer: a new `QUEUED` job and `replayed`.
 *
 * @param fixture - As for `job()`; `replayed` defaults to `false`.
 */
export function submittedJob<TType extends JobType = 'MOCK'>(
	fixture: JobFixture<TType> & { replayed?: boolean } = {},
): JobOfType<TType> & { replayed: boolean } {
	const { replayed = false, ...rest } = fixture;
	return { ...job<TType>(rest as JobFixture<TType>), replayed };
}

/**
 * The `job.updated` event for `from`'s current state, as the API builds it
 * (`docs/relay/integration.md` §2): `result`, `error` and `progress` only
 * when set, `cancelRequested` only when true, and none of `type`,
 * `pipelineId`, `payload`, `startedAt`, `finishedAt`, `modelUsage`.
 *
 * @param from - The job after the change.
 * @param overrides - Fields to set on the event (they win).
 */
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
