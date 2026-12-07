import type { NextRequest, NextResponse } from 'next/server';

import { HTTP_STATUS_CODES } from '@/shared/config';

import { relayLogout, relayRefresh } from '../api';
import {
	clearRefreshCookie,
	forbiddenOriginResponse,
	isSameOrigin,
	noContentResponse,
	notRevokedResponse,
	readRefreshCookie,
} from '../lib';

async function revokeEverySession(request: NextRequest): Promise<boolean> {
	const authorization = request.headers.get('Authorization');
	if (authorization) {
		const result = await relayLogout(authorization);
		if (result.kind === 'success') return true;

		const expired =
			result.kind === 'failure' &&
			result.status === HTTP_STATUS_CODES.UNAUTHORIZED;
		if (!expired) return false;
	}

	const refreshToken = readRefreshCookie(request);
	if (!refreshToken) return false;

	// Logout needs a live access token. The refresh token minted here is never stored, revoked or not.
	const refreshed = await relayRefresh(refreshToken);
	if (refreshed.kind !== 'success' || !refreshed.data.accessToken) {
		return false;
	}

	const retried = await relayLogout(`Bearer ${refreshed.data.accessToken}`);
	return retried.kind === 'success';
}

export async function handleLogout(
	request: NextRequest,
): Promise<NextResponse> {
	if (!isSameOrigin(request)) return forbiddenOriginResponse();

	const revoked = await revokeEverySession(request).catch(() => false);

	const response = revoked ? noContentResponse() : notRevokedResponse();
	clearRefreshCookie(response);
	return response;
}
