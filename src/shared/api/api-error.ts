import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

import {
	API_ERROR_CODES,
	type ApiErrorCode,
	FETCH_QUERY_ERROR_STATUS,
	getErrorCopy,
	HTTP_STATUS_CODES,
	NETWORK_ERROR_MESSAGE,
	referenceErrorMessage,
	resolveErrorCopy,
	UNKNOWN_ERROR_MESSAGE,
} from '@/shared/config';
import type { ApiError, RelayError } from '@/shared/types';

export {
	type ParsedValidationDetails,
	parseValidationDetails,
	type ValidationFieldError,
} from '@/shared/lib';

/**
 * What the base query fails with: `fetchBaseQuery`'s error plus the two
 * headers it drops. A `FetchBaseQueryError` keeps no headers, so only the base
 * query, which still holds `meta.response`, can read them.
 */
export type RelayQueryError = FetchBaseQueryError & {
	/** The body's `requestId`, else the `X-Request-Id` header; `null` without an answer. */
	requestId: string | null;
	/** `Retry-After` in whole seconds, when the answer carried one. */
	retryAfterSeconds: number | null;
};

/** `RelayError.code` for the two kinds that carry no API code (CCR-W1a-1). */
export const CLIENT_ERROR_CODES = {
	NETWORK_ERROR: 'NETWORK_ERROR',
	UNKNOWN_ERROR: 'UNKNOWN_ERROR',
} as const;

export type ClientErrorCode =
	(typeof CLIENT_ERROR_CODES)[keyof typeof CLIENT_ERROR_CODES];

/** A per-screen wording: fixed text, or built from the error. */
export type ErrorMessageCopy = string | ((error: RelayError) => string);

export type GetErrorMessageOptions = {
	/**
	 * Per-screen overrides by `RelayError.code`, checked before the shared
	 * map, e.g. the sign-in form words `FORBIDDEN` as the generic reference
	 * copy instead of the map's page copy (`docs/specs/session.md` → Copy).
	 */
	copy?: Readonly<
		Partial<Record<ApiErrorCode | ClientErrorCode, ErrorMessageCopy>>
	>;
	/**
	 * Replaces the generic "Something went wrong. Reference: …" for anything
	 * unexpected: an `unknown` error, an API code whose `ERROR_COPY` rule is
	 * `reference` (`INTERNAL_ERROR`, `NOT_FOUND`, `BAD_REQUEST`, …), or one the
	 * map doesn't know. When you pass it, show the `requestId` yourself.
	 */
	fallback?: string;
};

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose =>
	typeof value === 'object' && value !== null;

const RELAY_ERROR_KINDS: ReadonlySet<unknown> = new Set([
	'api',
	'network',
	'unknown',
]);

// RTK's own statuses for a request that got no answer at all.
const NO_ANSWER_STATUSES: ReadonlySet<unknown> = new Set([
	FETCH_QUERY_ERROR_STATUS,
	'TIMEOUT_ERROR',
]);

// The detail the API gives a path id that isn't a UUID: Zod's message, with
// no field in front (`docs/relay/api.md` §1, "The envelope").
const INVALID_PATH_ID_DETAIL = 'Invalid UUID';

function readEnvelope(
	data: unknown,
): { error: ApiError; requestId: string | null } | null {
	if (!isObject(data) || data.success !== false || !isObject(data.error)) {
		return null;
	}

	const { code, message, details } = data.error;
	if (typeof code !== 'string' || code === '') return null;

	const error: ApiError = {
		code,
		message: typeof message === 'string' ? message.trim() : '',
	};
	if (Array.isArray(details)) {
		error.details = details.filter(
			(detail): detail is string => typeof detail === 'string',
		);
	}

	// `requestId` sits beside `error`; one inside it (or a `category`) isn't
	// Relay's and is ignored.
	const requestId =
		typeof data.requestId === 'string' && data.requestId.trim() !== ''
			? data.requestId.trim()
			: null;

	return { error, requestId };
}

function readCapturedRequestId(e: Loose): string | null {
	return typeof e.requestId === 'string' && e.requestId.trim() !== ''
		? e.requestId.trim()
		: null;
}

function readRetryAfter(e: Loose): number | null {
	const value = e.retryAfterSeconds;
	return typeof value === 'number' && Number.isFinite(value) && value >= 0
		? value
		: null;
}

function networkError(): RelayError {
	return {
		kind: 'network',
		status: null,
		code: CLIENT_ERROR_CODES.NETWORK_ERROR,
		message: NETWORK_ERROR_MESSAGE,
		details: [],
		requestId: null,
		retryAfterSeconds: null,
		isCap: false,
	};
}

function unknownError(
	status: number | null,
	requestId: string | null,
): RelayError {
	return {
		kind: 'unknown',
		status,
		code: CLIENT_ERROR_CODES.UNKNOWN_ERROR,
		message: UNKNOWN_ERROR_MESSAGE,
		details: [],
		requestId,
		retryAfterSeconds: null,
		isCap: false,
	};
}

function apiError(
	status: number,
	error: ApiError,
	requestId: string | null,
	retryAfterSeconds: number | null,
): RelayError {
	return {
		kind: 'api',
		status,
		code: error.code,
		// No `requestId` here: the reference is shown on its own line beside
		// this message; `getErrorMessage` folds it in for one-line use.
		message: resolveErrorCopy(error.code, {
			message: error.message,
			retryAfterSeconds,
		}),
		details: error.details ?? [],
		requestId,
		retryAfterSeconds,
		// `TOO_MANY_REQUESTS` is the rate limit by definition, even when its
		// `Retry-After` couldn't be read; every other 429 without one is a cap.
		isCap:
			status === HTTP_STATUS_CODES.TOO_MANY_REQUESTS &&
			retryAfterSeconds === null &&
			error.code !== API_ERROR_CODES.TOO_MANY_REQUESTS,
	};
}

/** True when `value` is already a `RelayError` (so `getRelayError` keeps it). */
export function isRelayError(value: unknown): value is RelayError {
	return (
		isObject(value) &&
		RELAY_ERROR_KINDS.has(value.kind) &&
		typeof value.code === 'string' &&
		typeof value.message === 'string' &&
		Array.isArray(value.details) &&
		typeof value.isCap === 'boolean'
	);
}

/**
 * Reads anything a query, a mutation or `.unwrap()` rejected with into one
 * `RelayError` (C1, L2). Never throws.
 *
 * - An answer carrying Relay's error envelope → `kind: 'api'`, with the API's
 *   `code` and `details`, `requestId` from the body (else the `X-Request-Id`
 *   header the base query captured), `retryAfterSeconds` and `isCap`.
 * - No answer (`FETCH_ERROR`, `TIMEOUT_ERROR`) → `kind: 'network'`, code
 *   `NETWORK_ERROR`, "Can't reach Relay. Check your connection." (X-ERR-04).
 * - Anything else — an answer that isn't the envelope (a proxy's HTML `502`,
 *   an empty `500`), a `PARSING_ERROR`, a `SerializedError` from a thrown
 *   exception, `null` → `kind: 'unknown'`, code `UNKNOWN_ERROR`, with the
 *   HTTP status and `requestId` when there was an answer.
 *
 * `message` is the shared copy (`ERROR_COPY`), never a framework code's raw
 * `error.message` (AD2), and without the reference: see `RelayError.message`.
 *
 * @param e - Usually a `RelayQueryError`; a `RelayError` is returned as is.
 * @returns The normalised error.
 */
export function getRelayError(e: unknown): RelayError {
	if (isRelayError(e)) return e;
	if (!isObject(e)) return unknownError(null, null);

	const { status } = e;

	if (NO_ANSWER_STATUSES.has(status)) return networkError();

	if (typeof status === 'number') {
		const envelope = readEnvelope(e.data);
		const requestId = envelope?.requestId ?? readCapturedRequestId(e);

		return envelope
			? apiError(status, envelope.error, requestId, readRetryAfter(e))
			: unknownError(status, requestId);
	}

	if (status === 'PARSING_ERROR') {
		const original =
			typeof e.originalStatus === 'number' ? e.originalStatus : null;
		return unknownError(original, readCapturedRequestId(e));
	}

	return unknownError(null, readCapturedRequestId(e));
}

/**
 * One line to tell the user what went wrong, for a toast or a form's error
 * line (X-ERR-02..04). The wording comes from the code → copy map
 * (`ERROR_COPY`, `@/shared/config`), so a framework code's raw message
 * (`"Cannot GET /jobz"`) is never shown.
 *
 * In order: `options.copy[code]`; the network copy for `network`; for anything
 * unexpected (an `unknown` error, an API code whose rule is `reference`, or a
 * code the map doesn't know) `options.fallback`, else "Something went wrong.
 * Reference: {requestId}" (or the retry copy without a `requestId`); else the
 * map's rule for the API code (with the `Retry-After` wait).
 *
 * Beside a separate "Reference" line (as `ErrorState` shows it) use
 * `getRelayError(e).message` instead, so the reference isn't printed twice.
 *
 * @param e - Anything a request rejected with (see `getRelayError`).
 * @param options - Per-screen `copy` overrides and a `fallback`; both
 *   optional.
 * @returns The text to show; never empty.
 */
export function getErrorMessage(
	e: unknown,
	options: GetErrorMessageOptions = {},
): string {
	const error = getRelayError(e);
	const override = options.copy?.[error.code as ApiErrorCode | ClientErrorCode];

	if (override !== undefined) {
		return typeof override === 'function' ? override(error) : override;
	}
	if (error.kind === 'network') return error.message;
	// `getErrorCopy` gives a code the map doesn't know the reference rule too.
	if (error.kind !== 'api' || getErrorCopy(error.code).kind === 'reference') {
		return options.fallback ?? referenceErrorMessage(error.requestId);
	}
	return resolveErrorCopy(error.code, {
		message: error.message,
		retryAfterSeconds: error.retryAfterSeconds,
	});
}

/**
 * True for a cap on the account: a `429` without `Retry-After`
 * (`TOO_MANY_UNFINISHED_JOBS`, `TOO_MANY_RUNNING_PIPELINES`,
 * `TOO_MANY_UPLOADS`, `TOO_MANY_API_KEYS`; X-429-02). Never retry one on a
 * timer.
 */
export function isCapError(e: unknown): boolean {
	return getRelayError(e).isCap;
}

/**
 * True when the record a page asked for doesn't exist, or isn't the
 * account's: show the not-found state, without Retry (X-VAL-03).
 *
 * That is a `404` with a domain code (`JOB_NOT_FOUND`, `PIPELINE_NOT_FOUND`,
 * `ERROR_REPORT_NOT_FOUND`, `API_KEY_NOT_FOUND`, and any the API adds), or a
 * `400 VALIDATION_FAILED` whose details hold the bare `"Invalid UUID"` a path
 * id that isn't a UUID gets. `404 NOT_FOUND` is not: it means an unknown route,
 * a client bug that shows the reference copy.
 */
export function isNotFound(e: unknown): boolean {
	const error = getRelayError(e);
	if (error.kind !== 'api') return false;

	if (error.status === HTTP_STATUS_CODES.NOT_FOUND) {
		return error.code !== API_ERROR_CODES.NOT_FOUND;
	}
	return (
		error.code === API_ERROR_CODES.VALIDATION_FAILED &&
		error.details.includes(INVALID_PATH_ID_DETAIL)
	);
}
