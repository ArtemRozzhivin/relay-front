import {
	type BaseQueryApi,
	type BaseQueryFn,
	type FetchArgs,
	fetchBaseQuery,
	type FetchBaseQueryError,
	type FetchBaseQueryMeta,
	type QueryReturnValue,
} from '@reduxjs/toolkit/query/react';

import {
	API_ERROR_CODES,
	API_ROUTES,
	FETCH_QUERY_ERROR_STATUS,
	getPublicApiBaseUrl,
	HTTP_STATUS_CODES,
	SESSION_ROUTES,
} from '@/shared/config';

import { getRelayError, type RelayQueryError } from './api-error';
import {
	clearAccessToken,
	getAccessToken,
	refreshSession,
	sessionEnded,
	waitForRefresh,
} from './session';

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

// A new token can't fix a 401 from a route that sends none, and the session
// routes are this app's own, never the API's (`docs/specs/session.md` §5 step 6).
const ROUTES_WITHOUT_REAUTH: ReadonlySet<string> = new Set([
	...ROUTES_WITHOUT_BEARER,
	...Object.values(SESSION_ROUTES),
]);

// The API sends whole seconds (@nestjs/throttler's block remainder,
// `relay-api/node_modules/@nestjs/throttler/dist/throttler.guard.js:128-130`).
const DELTA_SECONDS = /^\d+$/;

// The token one send carries, handed to `prepareHeaders` through
// `extraOptions`, so the base query knows exactly which token each request
// went out with, and a resend can carry another.
const BEARER = Symbol('relay.bearer');

type FetchResult = QueryReturnValue<
	unknown,
	FetchBaseQueryError,
	FetchBaseQueryMeta
>;

const urlOf = (args: string | FetchArgs): string =>
	typeof args === 'string' ? args : args.url;

function readBearer(extraOptions: unknown): string | null {
	if (typeof extraOptions !== 'object' || extraOptions === null) return null;

	const token: unknown = (extraOptions as { [BEARER]?: unknown })[BEARER];
	return typeof token === 'string' && token !== '' ? token : null;
}

const fetchRelay = fetchBaseQuery({
	// Required and absolute since F0.2 (L4): the API is another origin.
	baseUrl: getPublicApiBaseUrl(),
	// No `credentials` option: the default keeps cookies off a cross-origin
	// request, and the API neither reads cookies nor allows credentials. No
	// Content-Type either: fetchBaseQuery sets `application/json` for a plain
	// object or array body only, and none for a request without a body.
	prepareHeaders: (headers, { arg, extraOptions }) => {
		const token = readBearer(extraOptions);

		if (token && !ROUTES_WITHOUT_BEARER.has(urlOf(arg))) {
			headers.set('Authorization', `Bearer ${token}`);
		}
		return headers;
	},
});

async function send(
	args: string | FetchArgs,
	api: BaseQueryApi,
	extraOptions: {},
	token: string | null,
): Promise<FetchResult> {
	return await fetchRelay(args, api, { ...extraOptions, [BEARER]: token });
}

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

function finish(
	result: FetchResult,
): QueryReturnValue<unknown, RelayQueryError, FetchBaseQueryMeta> {
	if (result.error === undefined) return result;

	return {
		error: toRelayQueryError(result.error, result.meta?.response),
		meta: result.meta,
	};
}

// Only a missing, bad or expired access token: `401` with `UNAUTHORIZED`
// (`relay-api/src/auth/guards/jwt-auth.guard.ts:32-34, 50-52`). Every other
// 401 code (`INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN`, …) is final.
function needsReauth(args: string | FetchArgs, result: FetchResult): boolean {
	if (result.error?.status !== HTTP_STATUS_CODES.UNAUTHORIZED) return false;
	if (ROUTES_WITHOUT_REAUTH.has(urlOf(args))) return false;

	return getRelayError(result.error).code === API_ERROR_CODES.UNAUTHORIZED;
}

// The refresh handler answered 429, 503 or nothing: the request fails as if
// the API hadn't answered, and the user stays signed in (SESSION-17).
function refreshUnavailable(
	meta: FetchBaseQueryMeta | undefined,
): QueryReturnValue<unknown, RelayQueryError, FetchBaseQueryMeta> {
	return {
		error: {
			status: FETCH_QUERY_ERROR_STATUS,
			error: 'The session refresh got no usable answer',
			requestId: null,
			retryAfterSeconds: null,
		},
		meta,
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
 *   a `FetchBaseQueryError` keeps no headers. Read it with `getRelayError`;
 * - re-authentication (SESSION-12, `docs/specs/session.md` §5). Before sending
 *   it waits for this tab's in-flight refresh. On `401` with code
 *   `UNAUTHORIZED`, and on no other answer:
 *   - the holder is empty (the session ended meanwhile) → the `401` as is;
 *   - the holder's token isn't the one the request went out with (a refresh
 *     settled meanwhile) → resent once with it, no refresh;
 *   - otherwise `refreshSession()`, shared with every caller in the tab. A
 *     session → resent once with the new Bearer: same URL, body and headers,
 *     `Idempotency-Key` included. `'signed-out'` → the holder is cleared,
 *     `sessionEnded({ reason: 'expired' })` is dispatched and the `401` is
 *     returned. `'unavailable'` → a `FETCH_ERROR` (a `network` `RelayError`),
 *     still signed in.
 *
 *   A resend's answer is final: a `401` on it is an ordinary error and the
 *   user stays signed in. The session routes never come through here.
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
	await waitForRefresh();

	const sentWith = getAccessToken();
	const first = await send(args, api, extraOptions, sentWith);
	if (!needsReauth(args, first)) return finish(first);

	const current = getAccessToken();
	if (current === null) return finish(first);

	// The request carried a token the holder no longer has: a refresh settled
	// while it was out, so the current token is already new. Refreshing again
	// would spend the cookie for nothing (60 a minute per address, M11).
	if (current !== sentWith) {
		return finish(await send(args, api, extraOptions, current));
	}

	const outcome = await refreshSession();

	if (outcome === 'signed-out') {
		clearAccessToken();
		api.dispatch(sessionEnded({ reason: 'expired' }));
		return finish(first);
	}
	if (outcome === 'unavailable') return refreshUnavailable(first.meta);

	// Resent once, and its answer is final: the refresh just succeeded, so a
	// second 401 isn't the session's fault, and only the refresh handler's 401
	// ends a session (`docs/specs/session.md` §5 step 3). No loop either way.
	return finish(await send(args, api, extraOptions, outcome.accessToken));
};
