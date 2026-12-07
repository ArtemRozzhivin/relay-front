import { getRelayError } from '@/shared/api';
import {
	FETCH_QUERY_ERROR_STATUS,
	HTTP_METHODS,
	REFRESH_CLIENT_TIMEOUT_MS,
	SESSION_ROUTES,
	SIGN_OUT_CLIENT_TIMEOUT_MS,
} from '@/shared/config';
import type { RelayError, Result, SignedIn } from '@/shared/types';

import type { SignInRequest } from '../model/sign-in';

const REQUEST_ID_HEADER = 'X-Request-Id';
const RETRY_AFTER_HEADER = 'Retry-After';

// The handlers send Retry-After in whole seconds only.
const DELTA_SECONDS = /^\d+$/;

type Failure = { ok: false; error: RelayError };

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string =>
	typeof value === 'string' && value !== '';

function readSignedIn(body: unknown): SignedIn | null {
	if (!isObject(body) || !isText(body.accessToken) || !isObject(body.user)) {
		return null;
	}

	const { id, email, role, createdAt } = body.user;
	if (!isText(id) || !isText(email) || !isText(role)) return null;

	const user = { id, email, role: role as SignedIn['user']['role'] };
	return {
		accessToken: body.accessToken,
		user: isText(createdAt) ? { ...user, createdAt } : user,
	};
}

function parseRetryAfter(value: string | null): number | null {
	const trimmed = value?.trim();
	return trimmed && DELTA_SECONDS.test(trimmed) ? Number(trimmed) : null;
}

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
		error: getRelayError({ status: FETCH_QUERY_ERROR_STATUS }),
	};
}

function failure(response: Response, data: unknown): Failure {
	return {
		ok: false,
		error: getRelayError({
			status: response.status,
			data,
			requestId: response.headers.get(REQUEST_ID_HEADER),
			retryAfterSeconds: parseRetryAfter(
				response.headers.get(RETRY_AFTER_HEADER),
			),
		}),
	};
}

export async function requestSignIn({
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
