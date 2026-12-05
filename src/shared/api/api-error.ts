import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

import {
	FETCH_QUERY_ERROR_STATUS,
	UNKNOWN_ERROR_MESSAGE,
} from '@/shared/config';
import type { ApiError, ApiErrorResponse } from '@/shared/types';

export type GetApiErrorMessageOptions = {
	fallbackMessage?: string;
	silentOnFetchError?: boolean;
};

/** A `VALIDATION_FAILED` detail that names a field, e.g. `payload.skus`. */
export type ValidationFieldError = {
	field: string;
	message: string;
};

/** `VALIDATION_FAILED` details, split by whether they name a field. */
export type ParsedValidationDetails = {
	fieldErrors: ValidationFieldError[];
	formErrors: string[];
};

const DETAIL_PATH_SEPARATOR = ': ';

// Relay's validation pipe (Nest's StandardSchemaValidationPipe) joins an
// issue's path keys and array indexes with dots (`payload.skus.0`) and adds the
// prefix only when the issue has a path. A prefix with anything else in it,
// such as the space in `Unrecognized key: "extra"`, is part of a message, not a
// field.
const FIELD_PATH = /^[\w$-]+(?:\.[\w$-]+)*$/;

function readErrorEnvelope(data: unknown): ApiErrorResponse | null {
	if (typeof data !== 'object' || data === null) return null;

	const body = data as {
		success?: unknown;
		error?: unknown;
		requestId?: unknown;
	};

	if (body.success !== false) return null;
	if (typeof body.error !== 'object' || body.error === null) return null;

	const err = body.error as Partial<Record<keyof ApiError, unknown>>;

	if (typeof err.code !== 'string' || err.code === '') return null;

	const error: ApiError = {
		code: err.code,
		message: typeof err.message === 'string' ? err.message.trim() : '',
	};

	if (Array.isArray(err.details)) {
		error.details = err.details.filter(
			(detail): detail is string => typeof detail === 'string',
		);
	}

	return {
		success: false,
		error,
		// TODO(F1.2): fall back to the X-Request-Id header. A FetchBaseQueryError
		// keeps no headers, so only the base query can capture it.
		requestId: typeof body.requestId === 'string' ? body.requestId : '',
	};
}

/**
 * Reads Relay's error envelope from an RTK Query error.
 *
 * @param error - What a rejected query or `.unwrap()` threw, usually a
 *   `FetchBaseQueryError`.
 * @returns The envelope with `requestId` read from the top level of the body,
 *   or `null` for a network failure or a body that isn't Relay's envelope
 *   (an HTML proxy page, an empty `204`, a thrown `Error`).
 */
export function getApiError(error: unknown): ApiErrorResponse | null {
	const e = error as FetchBaseQueryError | null;
	if (typeof e !== 'object' || e === null) return null;
	if (e.status === FETCH_QUERY_ERROR_STATUS) return null;

	return readErrorEnvelope(e.data);
}

/** True when the request got no answer at all (offline, CORS, DNS). */
export function isFetchBaseQueryNetworkError(error: unknown): boolean {
	return (
		typeof error === 'object' &&
		error !== null &&
		'status' in error &&
		(error as FetchBaseQueryError).status === FETCH_QUERY_ERROR_STATUS
	);
}

/**
 * The message to show for a failed request: Relay's `error.message`, else the
 * fallback.
 *
 * @param error - What a rejected query or `.unwrap()` threw.
 * @param options.fallbackMessage - Shown when the body carries no message.
 *   Defaults to `UNKNOWN_ERROR_MESSAGE`.
 * @param options.silentOnFetchError - For a network failure, return `''`
 *   (default `true`). `fetchErrorToastMiddleware` toasts rejected **mutations**
 *   only, so pass `false` when showing a query's error state.
 * @returns The message, `''` for a silenced network failure, or the fallback.
 */
export function getApiErrorMessage(
	error: unknown,
	options?: GetApiErrorMessageOptions,
): string {
	const fallback = options?.fallbackMessage ?? UNKNOWN_ERROR_MESSAGE;
	const silentOnFetchError = options?.silentOnFetchError ?? true;

	if (isFetchBaseQueryNetworkError(error)) {
		return silentOnFetchError ? '' : fallback;
	}
	return getApiError(error)?.error.message || fallback;
}

/**
 * Splits `VALIDATION_FAILED` details into field errors and form-level
 * messages. Each detail is split on its first `": "`: `"payload.skus: Too big"`
 * becomes field `payload.skus` with message `Too big`. A detail without a field
 * path in front (`"Invalid UUID"`, `"Unrecognized key: \"extra\""`) is a
 * form-level message, kept whole.
 *
 * @param details - `error.details` from the envelope; `undefined` is read as
 *   no details.
 * @returns Field errors in their original order, keyed by the API's dotted
 *   path (map it onto form field names yourself), and the form-level messages.
 */
export function parseValidationDetails(
	details: readonly string[] | undefined,
): ParsedValidationDetails {
	const parsed: ParsedValidationDetails = { fieldErrors: [], formErrors: [] };

	for (const detail of details ?? []) {
		const at = detail.indexOf(DETAIL_PATH_SEPARATOR);
		const field = at === -1 ? '' : detail.slice(0, at);

		if (FIELD_PATH.test(field)) {
			parsed.fieldErrors.push({
				field,
				message: detail.slice(at + DETAIL_PATH_SEPARATOR.length),
			});
		} else {
			parsed.formErrors.push(detail);
		}
	}

	return parsed;
}
