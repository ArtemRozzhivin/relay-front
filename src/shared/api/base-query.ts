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
	HTTP_HEADERS,
	HTTP_STATUS_CODES,
	SESSION_ROUTES,
} from '@/shared/config';
import { isRecord, serializeParams, trimmedText } from '@/shared/lib';

import {
	CLIENT_ERROR_CODES,
	getRelayError,
	type RelayQueryError,
} from './api-error';
import { parseRetryAfter } from './retry-after';
import {
	endSessionHere,
	getAccessToken,
	getSessionGeneration,
	refreshSession,
	waitForRefresh,
} from './session';

const ROUTES_WITHOUT_BEARER: ReadonlySet<string> = new Set([
	API_ROUTES.AUTH.LOGIN,
	API_ROUTES.AUTH.REGISTER,
	API_ROUTES.AUTH.REFRESH,
]);

const ROUTES_WITHOUT_REAUTH: ReadonlySet<string> = new Set([
	...ROUTES_WITHOUT_BEARER,
	...Object.values(SESSION_ROUTES),
]);

// Passed through extraOptions so the base query knows which token each send carried.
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
	baseUrl: getPublicApiBaseUrl(),
	paramsSerializer: serializeParams,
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

function readBodyRequestId(error: FetchBaseQueryError): string | null {
	const data: unknown = 'data' in error ? error.data : undefined;
	return isRecord(data) ? trimmedText(data.requestId) : null;
}

function toRelayQueryError(
	error: FetchBaseQueryError,
	response: Response | undefined,
): RelayQueryError {
	return {
		...error,
		requestId:
			readBodyRequestId(error) ??
			trimmedText(response?.headers.get(HTTP_HEADERS.REQUEST_ID)),
		retryAfterSeconds: parseRetryAfter(
			response?.headers.get(HTTP_HEADERS.RETRY_AFTER),
		),
		// RTK dates no failure: a wait read after a remount must count from the answer, not the mount.
		receivedAt: Date.now(),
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

function needsReauth(args: string | FetchArgs, result: FetchResult): boolean {
	if (result.error?.status !== HTTP_STATUS_CODES.UNAUTHORIZED) return false;
	if (ROUTES_WITHOUT_REAUTH.has(urlOf(args))) return false;

	return getRelayError(result.error).code === API_ERROR_CODES.UNAUTHORIZED;
}

function refreshUnavailable(
	meta: FetchBaseQueryMeta | undefined,
): QueryReturnValue<unknown, RelayQueryError, FetchBaseQueryMeta> {
	return {
		error: {
			status: FETCH_QUERY_ERROR_STATUS.FETCH_ERROR,
			error: 'The session refresh got no usable answer',
			requestId: null,
			retryAfterSeconds: null,
			receivedAt: Date.now(),
		},
		meta,
	};
}

// Read as kind 'aborted', which no hook toasts: the page that sent it belongs to the old session.
function dropped(
	meta: FetchBaseQueryMeta | undefined,
): QueryReturnValue<unknown, RelayQueryError, FetchBaseQueryMeta> {
	return {
		error: {
			status: FETCH_QUERY_ERROR_STATUS.CUSTOM_ERROR,
			error: CLIENT_ERROR_CODES.ABORTED,
			requestId: null,
			retryAfterSeconds: null,
			receivedAt: Date.now(),
		},
		meta,
	};
}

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
	const generation = getSessionGeneration();
	const first = await send(args, api, extraOptions, sentWith);
	if (!needsReauth(args, first)) return finish(first);

	const current = getAccessToken();
	// The session ended while this request was out: refreshing now could sign a signed-out tab back in.
	if (current === null) return finish(first);
	// Another session began while it was out (a sign-in, another account): a resend would act as it.
	if (getSessionGeneration() !== generation) return dropped(first.meta);

	// A refresh settled while this request was out: resend rather than spend the cookie again.
	if (current !== sentWith) {
		return finish(await send(args, api, extraOptions, current));
	}

	const outcome = await refreshSession({ backOff: true });

	if (outcome === 'signed-out') {
		endSessionHere(api.dispatch, 'expired');
		return finish(first);
	}
	if (outcome === 'unavailable') return refreshUnavailable(first.meta);
	if (getSessionGeneration() !== generation) return dropped(first.meta);

	// The resend's answer is final: a 401 right after a good refresh isn't the session's fault.
	return finish(await send(args, api, extraOptions, outcome.accessToken));
};
