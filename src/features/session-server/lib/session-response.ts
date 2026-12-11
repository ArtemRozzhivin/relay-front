import { NextResponse } from 'next/server';

import {
	API_ERROR_CODES,
	type ApiErrorCode,
	HTTP_HEADERS,
	HTTP_STATUS_CODES,
} from '@/shared/config';
import type { ApiErrorResponse, SignedIn } from '@/shared/types';

import { logSessionError } from './log-session-error';

export type PassedThroughError = {
	status: number;
	body: ApiErrorResponse;
	retryAfter: string | null;
};

// These answers carry tokens or end a session: nothing may cache them.
const NO_STORE = { 'Cache-Control': 'no-store' };

export function signedInResponse(session: SignedIn): NextResponse {
	const body: SignedIn = {
		accessToken: session.accessToken,
		user: session.user,
	};
	return NextResponse.json(body, {
		status: HTTP_STATUS_CODES.OK,
		headers: NO_STORE,
	});
}

export function noContentResponse(): NextResponse {
	return new NextResponse(null, {
		status: HTTP_STATUS_CODES.NO_CONTENT,
		headers: NO_STORE,
	});
}

export function notRevokedResponse(): NextResponse {
	return NextResponse.json(
		{ revoked: false },
		{
			status: HTTP_STATUS_CODES.OK,
			headers: NO_STORE,
		},
	);
}

export function sessionErrorResponse(
	status: number,
	code: ApiErrorCode,
	message: string,
): NextResponse {
	const body: ApiErrorResponse = {
		success: false,
		error: { code, message },
		requestId: crypto.randomUUID(),
	};
	logSessionError('route', body);
	return NextResponse.json(body, { status, headers: NO_STORE });
}

export function passedThroughErrorResponse({
	status,
	body,
	retryAfter,
}: PassedThroughError): NextResponse {
	return NextResponse.json(body, {
		status,
		headers:
			retryAfter === null
				? NO_STORE
				: { ...NO_STORE, [HTTP_HEADERS.RETRY_AFTER]: retryAfter },
	});
}

export const forbiddenOriginResponse = (): NextResponse =>
	sessionErrorResponse(
		HTTP_STATUS_CODES.FORBIDDEN,
		API_ERROR_CODES.FORBIDDEN,
		'Origin missing or not this app',
	);

export const relayUnavailableResponse = (
	message = 'Relay gave no usable answer',
): NextResponse =>
	sessionErrorResponse(
		HTTP_STATUS_CODES.SERVICE_UNAVAILABLE,
		API_ERROR_CODES.SERVICE_UNAVAILABLE,
		message,
	);
