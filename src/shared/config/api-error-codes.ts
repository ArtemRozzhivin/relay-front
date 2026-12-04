/**
 * Every `error.code` the Relay API answers over HTTP: the list in
 * `docs/relay/api.md` §9, plus `SERVICE_UNAVAILABLE` (the API's global filter
 * names a `503` that way). Branch on these, never on `error.message` or on
 * the HTTP status alone. A code missing here is still possible (the API may
 * add one): treat it as unexpected, as `getErrorCopy` does.
 */
export const API_ERROR_CODES = {
	// 400
	VALIDATION_FAILED: 'VALIDATION_FAILED',
	BAD_REQUEST: 'BAD_REQUEST',
	IDEMPOTENCY_KEY_REQUIRED: 'IDEMPOTENCY_KEY_REQUIRED',
	IDEMPOTENCY_KEY_RESERVED: 'IDEMPOTENCY_KEY_RESERVED',
	// 401
	UNAUTHORIZED: 'UNAUTHORIZED',
	INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
	INVALID_REFRESH_TOKEN: 'INVALID_REFRESH_TOKEN',
	// 403
	FORBIDDEN: 'FORBIDDEN',
	API_KEY_NOT_ALLOWED: 'API_KEY_NOT_ALLOWED',
	API_KEY_SCOPE_MISSING: 'API_KEY_SCOPE_MISSING',
	API_KEYS_DISABLED: 'API_KEYS_DISABLED',
	// 404
	NOT_FOUND: 'NOT_FOUND',
	JOB_NOT_FOUND: 'JOB_NOT_FOUND',
	PIPELINE_NOT_FOUND: 'PIPELINE_NOT_FOUND',
	ERROR_REPORT_NOT_FOUND: 'ERROR_REPORT_NOT_FOUND',
	API_KEY_NOT_FOUND: 'API_KEY_NOT_FOUND',
	// 409
	EMAIL_ALREADY_REGISTERED: 'EMAIL_ALREADY_REGISTERED',
	JOB_NOT_DEAD_LETTERED: 'JOB_NOT_DEAD_LETTERED',
	JOB_ALREADY_FINISHED: 'JOB_ALREADY_FINISHED',
	JOB_NOT_CANCELLABLE: 'JOB_NOT_CANCELLABLE',
	// 413, 415
	PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
	UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
	// 422
	IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
	UPLOAD_NOT_FOUND: 'UPLOAD_NOT_FOUND',
	// 429
	TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
	TOO_MANY_UNFINISHED_JOBS: 'TOO_MANY_UNFINISHED_JOBS',
	TOO_MANY_RUNNING_PIPELINES: 'TOO_MANY_RUNNING_PIPELINES',
	TOO_MANY_UPLOADS: 'TOO_MANY_UPLOADS',
	TOO_MANY_API_KEYS: 'TOO_MANY_API_KEYS',
	// 500
	INTERNAL_ERROR: 'INTERNAL_ERROR',
	// 503
	SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;

export type ApiErrorCode =
	(typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

/**
 * The four caps on an account: a `429` **without** `Retry-After`. A place
 * frees when a job or pipeline finishes, a key is revoked, or an upload slip
 * turns 24 hours old. The API doesn't say when, so never retry these on a
 * timer.
 */
export const CAP_ERROR_CODES = [
	API_ERROR_CODES.TOO_MANY_UNFINISHED_JOBS,
	API_ERROR_CODES.TOO_MANY_RUNNING_PIPELINES,
	API_ERROR_CODES.TOO_MANY_UPLOADS,
	API_ERROR_CODES.TOO_MANY_API_KEYS,
] as const;

export type CapErrorCode = (typeof CAP_ERROR_CODES)[number];

/**
 * Codes the API's framework layer writes (Nest's HTTP exceptions, the body
 * parser, the rate limiter, the validation pipe, the catch-all) rather than
 * its own domain errors. Their `error.message` is raw framework text, such as
 * `"Cannot GET /jobz"` or a JSON parser's message, so the dashboard never
 * shows it (`relay-api/src/common/filters/domain-exception.filter.ts`).
 */
export const FRAMEWORK_ERROR_CODES = [
	API_ERROR_CODES.VALIDATION_FAILED,
	API_ERROR_CODES.BAD_REQUEST,
	API_ERROR_CODES.UNAUTHORIZED,
	API_ERROR_CODES.FORBIDDEN,
	API_ERROR_CODES.NOT_FOUND,
	API_ERROR_CODES.PAYLOAD_TOO_LARGE,
	API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
	API_ERROR_CODES.TOO_MANY_REQUESTS,
	API_ERROR_CODES.INTERNAL_ERROR,
	API_ERROR_CODES.SERVICE_UNAVAILABLE,
] as const;

export type FrameworkErrorCode = (typeof FRAMEWORK_ERROR_CODES)[number];

const API_ERROR_CODE_SET: ReadonlySet<string> = new Set(
	Object.values(API_ERROR_CODES),
);
const CAP_ERROR_CODE_SET: ReadonlySet<string> = new Set(CAP_ERROR_CODES);

/** True when `code` is one this dashboard knows (see `API_ERROR_CODES`). */
export function isApiErrorCode(code: unknown): code is ApiErrorCode {
	return typeof code === 'string' && API_ERROR_CODE_SET.has(code);
}

/**
 * True when `code` names a cap on the account. A cap is also told apart by
 * its `429` arriving without `Retry-After` (`docs/relay/api.md` §1).
 */
export function isCapErrorCode(code: unknown): code is CapErrorCode {
	return typeof code === 'string' && CAP_ERROR_CODE_SET.has(code);
}
