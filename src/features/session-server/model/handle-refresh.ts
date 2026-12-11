import type { NextRequest, NextResponse } from 'next/server';

import { API_ERROR_CODES, HTTP_STATUS_CODES } from '@/shared/config';
import { authUserFromToken } from '@/shared/lib';

import { relayRefresh } from '../api';
import {
	clearRefreshCookie,
	forbiddenOriginResponse,
	isSameOrigin,
	passedThroughErrorResponse,
	readRefreshCookie,
	relayUnavailableResponse,
	sessionErrorResponse,
	setRefreshCookie,
	signedInResponse,
} from '../lib';

export async function handleRefresh(
	request: NextRequest,
): Promise<NextResponse> {
	if (!isSameOrigin(request)) return forbiddenOriginResponse();

	const refreshToken = readRefreshCookie(request);
	if (!refreshToken) {
		// No Set-Cookie: clearing a cookie this request didn't carry could erase one another tab's sign-in just set.
		return sessionErrorResponse(
			HTTP_STATUS_CODES.UNAUTHORIZED,
			API_ERROR_CODES.INVALID_REFRESH_TOKEN,
			'No session cookie',
		);
	}

	const result = await relayRefresh(refreshToken);

	if (result.kind === 'failure') {
		if (result.status === HTTP_STATUS_CODES.UNAUTHORIZED) {
			const response = passedThroughErrorResponse(result);
			clearRefreshCookie(response);
			return response;
		}
		if (result.status === HTTP_STATUS_CODES.TOO_MANY_REQUESTS) {
			return passedThroughErrorResponse(result);
		}
		return relayUnavailableResponse(`Relay answered ${result.status}`);
	}
	if (result.kind === 'unavailable') return relayUnavailableResponse();

	const { accessToken } = result.data;
	const user = accessToken ? authUserFromToken(accessToken) : null;
	const response =
		accessToken && user
			? signedInResponse({ accessToken, user })
			: relayUnavailableResponse(
					'No user could be read from the new access token',
				);

	// The API has spent the old token: the new one is kept even when this answer is a 503.
	setRefreshCookie(response, result.data.refreshToken);
	return response;
}
