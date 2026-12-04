import {
	type BaseQueryFn,
	type FetchArgs,
	fetchBaseQuery,
	type FetchBaseQueryError,
	type FetchBaseQueryMeta,
} from '@reduxjs/toolkit/query/react';

import { API_ROUTES, getPublicApiBaseUrl } from '@/shared/config';

import type { RelayQueryError } from './api-error';
import { getAccessToken } from './session';

// Both are in the API's CORS `exposedHeaders`
// (`relay-api/src/configure-app.ts:49`), so the browser may read them.
const REQUEST_ID_HEADER = 'X-Request-Id';
const RETRY_AFTER_HEADER = 'Retry-After';

// The routes that take no Bearer (X-ENV-04). Login and refresh go through the
// session handlers, never here; register is called from the browser.
const ROUTES_WITHOUT_BEARER: ReadonlySet<string> = new Set([
	API_ROUTES.AUTH.LOGIN,
	API_ROUTES.AUTH.REGISTER,
	API_ROUTES.AUTH.REFRESH,
]);

// The API sends whole seconds (@nestjs/throttler's block remainder,
// `relay-api/node_modules/@nestjs/throttler/dist/throttler.guard.js:128-130`).
const DELTA_SECONDS = /^\d+$/;

const fetchRelay = fetchBaseQuery({
	// Required and absolute since F0.2 (L4): the API is another origin.
	baseUrl: getPublicApiBaseUrl(),
	// No `credentials` option: the default keeps cookies off a cross-origin
	// request, and the API neither reads cookies nor allows credentials. No
	// Content-Type either: fetchBaseQuery sets `application/json` for a plain
	// object or array body only, and none for a request without a body.
	prepareHeaders: (headers, { arg }) => {
		const url = typeof arg === 'string' ? arg : arg.url;
		const token = getAccessToken();

		if (token && !ROUTES_WITHOUT_BEARER.has(url)) {
			headers.set('Authorization', `Bearer ${token}`);
		}
		return headers;
	},
});

function parseRetryAfter(value: string | null | undefined): number | null {
	const trimmed = value?.trim();
	return trimmed && DELTA_SECONDS.test(trimmed) ? Number(trimmed) : null;
}

function readBodyRequestId(error: FetchBaseQueryError): string | null {
	const data: unknown = 'data' in error ? error.data : undefined;
	if (typeof data !== 'object' || data === null) return null;

	const { requestId } = data as { requestId?: unknown };
	return typeof requestId === 'string' && requestId.trim() !== ''
		? requestId.trim()
		: null;
}

function toRelayQueryError(
	error: FetchBaseQueryError,
	response: Response | undefined,
): RelayQueryError {
	const headerRequestId = response?.headers.get(REQUEST_ID_HEADER)?.trim();

	return {
		...error,
		requestId: readBodyRequestId(error) ?? (headerRequestId || null),
		retryAfterSeconds: parseRetryAfter(
			response?.headers.get(RETRY_AFTER_HEADER),
		),
	};
}

/**
 * The base query every Relay endpoint runs through (C4): `fetchBaseQuery` on
 * `NEXT_PUBLIC_API_URL`, with
 *
 * - `Authorization: Bearer <token>` from the in-memory token holder on every
 *   route but `/auth/login`, `/auth/register` and `/auth/refresh`, and none
 *   while signed out (X-ENV-04, SESSION-11);
 * - `Content-Type: application/json` only when the body is an object or an
 *   array; never `credentials` (no cookie ever goes to the API);
 * - every error turned into a `RelayQueryError`: `fetchBaseQuery`'s error plus
 *   `requestId` (the body's, else the `X-Request-Id` header) and
 *   `retryAfterSeconds` from `Retry-After`, read from `meta.response` because
 *   a `FetchBaseQueryError` keeps no headers. Read it with `getRelayError`.
 *
 * Re-authentication on `401 UNAUTHORIZED` (one refresh, one resend) is added
 * here by F1.7 (`docs/specs/session.md` §5).
 *
 * @returns `{ data, meta }` on success (the envelope, unwrapped per endpoint
 *   in `transformResponse`), else `{ error: RelayQueryError, meta }`.
 */
export const baseQuery: BaseQueryFn<
	string | FetchArgs,
	unknown,
	RelayQueryError,
	// fetchBaseQuery's own extra-options type.
	{},
	FetchBaseQueryMeta
> = async (args, api, extraOptions) => {
	const result = await fetchRelay(args, api, extraOptions);
	if (result.error === undefined) return result;

	return {
		error: toRelayQueryError(result.error, result.meta?.response),
		meta: result.meta,
	};
};
