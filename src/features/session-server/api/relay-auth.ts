import { API_ROUTES, getPublicApiBaseUrl, HTTP_METHODS } from '@/shared/config';
import { isAuthRole } from '@/shared/lib';
import type { ApiErrorResponse, SignedIn } from '@/shared/types';

import { RELAY_AUTH_TIMEOUT_MS } from '../config';

export type RelayAuthFailure = {
	kind: 'failure';
	status: number;
	body: ApiErrorResponse;
	retryAfter: string | null;
};

export type RelayAuthResult<TData> =
	{ kind: 'success'; data: TData } | RelayAuthFailure | { kind: 'unavailable' };

export type RelayCredentials = { email: unknown; password: unknown };

export type RelaySession = {
	accessToken: string;
	refreshToken: string;
	user: SignedIn['user'];
};

export type RelayTokens = { accessToken: string | null; refreshToken: string };

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string =>
	typeof value === 'string' && value !== '';

function isErrorEnvelope(body: unknown): body is ApiErrorResponse {
	return (
		isObject(body) &&
		body.success === false &&
		isObject(body.error) &&
		isText(body.error.code) &&
		typeof body.error.message === 'string' &&
		typeof body.requestId === 'string'
	);
}

async function postAuth(
	path: string,
	init: { body?: Loose; authorization?: string },
): Promise<RelayAuthResult<unknown>> {
	const headers = new Headers();
	if (init.body) headers.set('Content-Type', 'application/json');
	if (init.authorization) headers.set('Authorization', init.authorization);

	let response: Response;
	try {
		response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
			method: HTTP_METHODS.POST,
			headers,
			body: init.body ? JSON.stringify(init.body) : undefined,
			signal: AbortSignal.timeout(RELAY_AUTH_TIMEOUT_MS),
		});
	} catch {
		return { kind: 'unavailable' };
	}

	const text = await response.text().catch(() => null);
	if (text === null) return { kind: 'unavailable' };

	let body: unknown = null;
	try {
		body = text === '' ? null : JSON.parse(text);
	} catch {
		return { kind: 'unavailable' };
	}

	if (response.ok) {
		if (body === null) return { kind: 'success', data: null };
		return isObject(body) && body.success === true
			? { kind: 'success', data: body.data }
			: { kind: 'unavailable' };
	}

	return isErrorEnvelope(body)
		? {
				kind: 'failure',
				status: response.status,
				body,
				retryAfter: response.headers.get('Retry-After'),
			}
		: { kind: 'unavailable' };
}

function readSession(data: unknown): RelaySession | null {
	if (
		!isObject(data) ||
		!isText(data.accessToken) ||
		!isText(data.refreshToken) ||
		!isObject(data.user)
	) {
		return null;
	}

	const { user } = data;
	if (!isText(user.id) || !isText(user.email) || !isAuthRole(user.role)) {
		return null;
	}

	return {
		accessToken: data.accessToken,
		refreshToken: data.refreshToken,
		user: user as SignedIn['user'],
	};
}

function readTokens(data: unknown): RelayTokens | null {
	if (!isObject(data) || !isText(data.refreshToken)) return null;

	return {
		accessToken: isText(data.accessToken) ? data.accessToken : null,
		refreshToken: data.refreshToken,
	};
}

function narrow<TData>(
	result: RelayAuthResult<unknown>,
	read: (data: unknown) => TData | null,
): RelayAuthResult<TData> {
	if (result.kind !== 'success') return result;

	const data = read(result.data);
	return data === null ? { kind: 'unavailable' } : { kind: 'success', data };
}

export async function relayLogin({
	email,
	password,
}: RelayCredentials): Promise<RelayAuthResult<RelaySession>> {
	const result = await postAuth(API_ROUTES.AUTH.LOGIN, {
		body: { email, password },
	});
	return narrow(result, readSession);
}

export async function relayRefresh(
	refreshToken: string,
): Promise<RelayAuthResult<RelayTokens>> {
	const result = await postAuth(API_ROUTES.AUTH.REFRESH, {
		body: { refreshToken },
	});
	return narrow(result, readTokens);
}

export async function relayLogout(
	authorization: string,
): Promise<RelayAuthResult<unknown>> {
	return postAuth(API_ROUTES.AUTH.LOGOUT, { authorization });
}
