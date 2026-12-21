import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

import {
	API_ERROR_CODES,
	type ApiErrorCode,
	FETCH_QUERY_ERROR_STATUS,
	getErrorCopy,
	HTTP_STATUS_CODES,
	isCapErrorCode,
	NETWORK_ERROR_MESSAGE,
	referenceErrorMessage,
	resolveErrorCopy,
	UNKNOWN_ERROR_MESSAGE,
} from '@/shared/config';
import { isRecord, trimmedText } from '@/shared/lib';
import {
	type ApiError,
	RELAY_ERROR_KINDS,
	type RelayError,
} from '@/shared/types';

export type RelayQueryError = FetchBaseQueryError & {
	requestId: string | null;
	retryAfterSeconds: number | null;
	receivedAt: number;
};

export const CLIENT_ERROR_CODES = {
	NETWORK_ERROR: 'NETWORK_ERROR',
	UNKNOWN_ERROR: 'UNKNOWN_ERROR',
	ABORTED: 'ABORTED',
} as const;

export type ClientErrorCode =
	(typeof CLIENT_ERROR_CODES)[keyof typeof CLIENT_ERROR_CODES];

// For a flow that shows every failure itself: as handledCodes, the entity hooks toast none.
export const EVERY_ERROR_CODE: readonly string[] = [
	...Object.values(API_ERROR_CODES),
	CLIENT_ERROR_CODES.UNKNOWN_ERROR,
];

export type ErrorMessageCopy = string | ((error: RelayError) => string);

export type GetErrorMessageOptions = {
	copy?: Readonly<
		Partial<Record<ApiErrorCode | ClientErrorCode, ErrorMessageCopy>>
	>;
	fallback?: string;
};

const RELAY_ERROR_KIND_SET: ReadonlySet<unknown> = new Set(RELAY_ERROR_KINDS);

const NO_ANSWER_STATUSES: ReadonlySet<unknown> = new Set([
	FETCH_QUERY_ERROR_STATUS.FETCH_ERROR,
	FETCH_QUERY_ERROR_STATUS.TIMEOUT_ERROR,
]);

const INVALID_PATH_ID_DETAIL = 'Invalid UUID';

const SECOND_MS = 1000;

function readEnvelope(
	data: unknown,
): { error: ApiError; requestId: string | null } | null {
	if (!isRecord(data) || data.success !== false || !isRecord(data.error)) {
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

	return { error, requestId: trimmedText(data.requestId) };
}

function readRetryAfter(e: Record<string, unknown>): number | null {
	const value = e.retryAfterSeconds;
	return typeof value === 'number' && Number.isFinite(value) && value >= 0
		? value
		: null;
}

function readReceivedAt(e: Record<string, unknown>): number | null {
	const value = e.receivedAt;
	return typeof value === 'number' && Number.isFinite(value) ? value : null;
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
		receivedAt: null,
		isCap: false,
	};
}

function unknownError(
	status: number | null,
	requestId: string | null,
	receivedAt: number | null,
): RelayError {
	return {
		kind: 'unknown',
		status,
		code: CLIENT_ERROR_CODES.UNKNOWN_ERROR,
		message: UNKNOWN_ERROR_MESSAGE,
		details: [],
		requestId,
		retryAfterSeconds: null,
		receivedAt,
		isCap: false,
	};
}

function abortedError(): RelayError {
	return {
		kind: 'aborted',
		status: null,
		code: CLIENT_ERROR_CODES.ABORTED,
		message: UNKNOWN_ERROR_MESSAGE,
		details: [],
		requestId: null,
		retryAfterSeconds: null,
		receivedAt: null,
		isCap: false,
	};
}

function apiError(
	status: number,
	error: ApiError,
	requestId: string | null,
	retryAfterSeconds: number | null,
	receivedAt: number | null,
): RelayError {
	return {
		kind: 'api',
		status,
		code: error.code,
		// No Retry-After in it: a stored "in 60 s" would never count down where it is shown.
		message: resolveErrorCopy(error.code, { message: error.message }),
		details: error.details ?? [],
		requestId,
		retryAfterSeconds,
		receivedAt,
		isCap: isCapErrorCode(error.code),
	};
}

export function isRelayError(value: unknown): value is RelayError {
	return (
		isRecord(value) &&
		RELAY_ERROR_KIND_SET.has(value.kind) &&
		typeof value.code === 'string' &&
		typeof value.message === 'string' &&
		Array.isArray(value.details) &&
		typeof value.isCap === 'boolean'
	);
}

export function getRelayError(e: unknown): RelayError {
	if (isRelayError(e)) return e;
	if (!isRecord(e)) return unknownError(null, null, null);
	// What unwrap() rejects with once resetApiState has aborted the request.
	if (e.name === 'AbortError') return abortedError();
	if (
		e.status === FETCH_QUERY_ERROR_STATUS.CUSTOM_ERROR &&
		e.error === CLIENT_ERROR_CODES.ABORTED
	) {
		return abortedError();
	}

	const { status } = e;

	if (NO_ANSWER_STATUSES.has(status)) return networkError();

	if (typeof status === 'number') {
		const envelope = readEnvelope(e.data);
		const requestId = envelope?.requestId ?? trimmedText(e.requestId);

		return envelope
			? apiError(
					status,
					envelope.error,
					requestId,
					readRetryAfter(e),
					readReceivedAt(e),
				)
			: unknownError(status, requestId, readReceivedAt(e));
	}

	if (status === FETCH_QUERY_ERROR_STATUS.PARSING_ERROR) {
		const original =
			typeof e.originalStatus === 'number' ? e.originalStatus : null;
		return unknownError(original, trimmedText(e.requestId), readReceivedAt(e));
	}

	return unknownError(null, trimmedText(e.requestId), readReceivedAt(e));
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

// Only Relay's own refusal below 500 comes before the work; a request that may have reached it
// (no answer, one that isn't Relay's, an abort after sending, a 5xx) may have been applied.
export function isOutcomeUnknown(e: unknown): boolean {
	const error = getRelayError(e);
	switch (error.kind) {
		case 'api':
			return (error.status ?? 0) >= HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR;
		case 'network':
		case 'unknown':
		case 'aborted':
			return true;
	}
}

export function rateLimitWait(error: RelayError | null): number | null {
	if (
		error?.code !== API_ERROR_CODES.TOO_MANY_REQUESTS ||
		error.retryAfterSeconds === null
	) {
		return null;
	}

	const waitedMs =
		error.receivedAt === null ? 0 : Date.now() - error.receivedAt;
	const left = Math.ceil(error.retryAfterSeconds - waitedMs / SECOND_MS);
	return left > 0 ? left : null;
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
