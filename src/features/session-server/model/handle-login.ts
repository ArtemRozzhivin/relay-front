import type { NextRequest, NextResponse } from 'next/server';

import { API_ERROR_CODES, HTTP_STATUS_CODES } from '@/shared/config';

import { type RelayCredentials, relayLogin } from '../api';
import { LOGIN_BODY_MAX_BYTES } from '../config';
import {
	forbiddenOriginResponse,
	isSameOrigin,
	passedThroughErrorResponse,
	readBodyText,
	relayUnavailableResponse,
	sessionErrorResponse,
	setRefreshCookie,
	signedInResponse,
} from '../lib';

function parseCredentials(text: string): RelayCredentials | null {
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return null;
	}
	if (typeof body !== 'object' || body === null || Array.isArray(body)) {
		return null;
	}

	// The API refuses unknown keys, so only these two go on.
	const { email, password } = body as Record<string, unknown>;
	return { email, password };
}

export async function handleLogin(request: NextRequest): Promise<NextResponse> {
	if (!isSameOrigin(request)) return forbiddenOriginResponse();

	const body = await readBodyText(request, LOGIN_BODY_MAX_BYTES);
	if (body.kind === 'too-large') {
		return sessionErrorResponse(
			HTTP_STATUS_CODES.PAYLOAD_TOO_LARGE,
			API_ERROR_CODES.PAYLOAD_TOO_LARGE,
			`The body is over ${LOGIN_BODY_MAX_BYTES} bytes`,
		);
	}

	const credentials = body.kind === 'text' ? parseCredentials(body.text) : null;
	if (!credentials) {
		return sessionErrorResponse(
			HTTP_STATUS_CODES.BAD_REQUEST,
			API_ERROR_CODES.BAD_REQUEST,
			'The body is not a JSON object',
		);
	}

	const result = await relayLogin(credentials);
	if (result.kind === 'failure') return passedThroughErrorResponse(result);
	if (result.kind === 'unavailable') return relayUnavailableResponse();

	const { accessToken, refreshToken, user } = result.data;
	const response = signedInResponse({ accessToken, user });
	setRefreshCookie(response, refreshToken);
	return response;
}
