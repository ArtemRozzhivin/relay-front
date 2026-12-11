import {
	getRelayError,
	parseRetryAfter,
	withSessionLockOrWithout,
} from '@/shared/api';
import {
	FETCH_QUERY_ERROR_STATUS,
	HTTP_HEADERS,
	HTTP_METHODS,
	REFRESH_CLIENT_TIMEOUT_MS,
	SESSION_ROUTES,
	SIGN_IN_LOCK_WAIT_MS,
	SIGN_OUT_CLIENT_TIMEOUT_MS,
} from '@/shared/config';
import { readSignedIn } from '@/shared/lib';
import type { RelayError, Result, SignedIn } from '@/shared/types';

import type { SignInRequest } from '../model/sign-in';

type Failure = { ok: false; error: RelayError };

async function post(
	path: string,
	init: RequestInit,
	timeoutMs: number,
): Promise<Response | null> {
	try {
		return await fetch(path, {
			...init,
			method: HTTP_METHODS.POST,
			signal: AbortSignal.timeout(timeoutMs),
		});
	} catch {
		return null;
	}
}

async function readBody(response: Response): Promise<unknown> {
	return await response.json().catch(() => undefined);
}

function noAnswer(): Failure {
	return {
		ok: false,
		error: getRelayError({ status: FETCH_QUERY_ERROR_STATUS.FETCH_ERROR }),
	};
}

function failure(response: Response, data: unknown): Failure {
	return {
		ok: false,
		error: getRelayError({
			status: response.status,
			data,
			requestId: response.headers.get(HTTP_HEADERS.REQUEST_ID),
			retryAfterSeconds: parseRetryAfter(
				response.headers.get(HTTP_HEADERS.RETRY_AFTER),
			),
		}),
	};
}

async function sendSignIn({
	email,
	password,
}: SignInRequest): Promise<Result<SignedIn>> {
	const response = await post(
		SESSION_ROUTES.LOGIN,
		{
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, password }),
		},
		REFRESH_CLIENT_TIMEOUT_MS,
	);
	if (!response) return noAnswer();

	const body = await readBody(response);
	const session = response.ok ? readSignedIn(body) : null;

	return session ? { ok: true, data: session } : failure(response, body);
}

export async function requestSignIn(
	credentials: SignInRequest,
): Promise<Result<SignedIn>> {
	// A refresh in another tab whose API answers 401 clears the cookie by name: it would erase the one this sets.
	return await withSessionLockOrWithout(() => sendSignIn(credentials), {
		waitMs: SIGN_IN_LOCK_WAIT_MS,
	});
}

export async function requestSignOut(
	accessToken: string | null,
): Promise<Result<{ status: number }>> {
	const response = await post(
		SESSION_ROUTES.LOGOUT,
		{ headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} },
		SIGN_OUT_CLIENT_TIMEOUT_MS,
	);
	if (!response) return noAnswer();
	if (response.ok) return { ok: true, data: { status: response.status } };

	return failure(response, await readBody(response));
}
