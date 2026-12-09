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

export type RelayQueryError = FetchBaseQueryError & {
	requestId: string | null;
	retryAfterSeconds: number | null;
};

export const CLIENT_ERROR_CODES = {
	NETWORK_ERROR: 'NETWORK_ERROR',
	UNKNOWN_ERROR: 'UNKNOWN_ERROR',
} as const;

export type ClientErrorCode =
	(typeof CLIENT_ERROR_CODES)[keyof typeof CLIENT_ERROR_CODES];

export type ErrorMessageCopy = string | ((error: RelayError) => string);

export type GetErrorMessageOptions = {
	copy?: Readonly<
		Partial<Record<ApiErrorCode | ClientErrorCode, ErrorMessageCopy>>
	>;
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

const NO_ANSWER_STATUSES: ReadonlySet<unknown> = new Set([
	FETCH_QUERY_ERROR_STATUS,
	'TIMEOUT_ERROR',
]);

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
		message: resolveErrorCopy(error.code, {
			message: error.message,
			retryAfterSeconds,
		}),
		details: error.details ?? [],
		requestId,
		retryAfterSeconds,
		// Caps answer 429 without Retry-After; TOO_MANY_REQUESTS is the rate limit even without one.
		isCap:
			status === HTTP_STATUS_CODES.TOO_MANY_REQUESTS &&
			retryAfterSeconds === null &&
			error.code !== API_ERROR_CODES.TOO_MANY_REQUESTS,
	};
}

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
	if (error.kind !== 'api' || getErrorCopy(error.code).kind === 'reference') {
		return options.fallback ?? referenceErrorMessage(error.requestId);
	}
	return resolveErrorCopy(error.code, {
		message: error.message,
		retryAfterSeconds: error.retryAfterSeconds,
	});
}

export function isCapError(e: unknown): boolean {
	return getRelayError(e).isCap;
}

export function rateLimitWait(error: RelayError | null): number | null {
	return error?.code === API_ERROR_CODES.TOO_MANY_REQUESTS
		? error.retryAfterSeconds
		: null;
}

export function isNotFound(e: unknown): boolean {
	const error = getRelayError(e);
	if (error.kind !== 'api') return false;

	if (error.status === HTTP_STATUS_CODES.NOT_FOUND) {
		// A plain NOT_FOUND is an unknown route, a client bug, not a missing record.
		return error.code !== API_ERROR_CODES.NOT_FOUND;
	}
	return (
		error.code === API_ERROR_CODES.VALIDATION_FAILED &&
		error.details.includes(INVALID_PATH_ID_DETAIL)
	);
}
