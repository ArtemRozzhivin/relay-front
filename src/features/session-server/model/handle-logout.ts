import type { NextRequest, NextResponse } from 'next/server';

import { HTTP_STATUS_CODES } from '@/shared/config';

import { relayLogout, relayRefresh } from '../api';
import {
	clearRefreshCookie,
	forbiddenOriginResponse,
	isSameOrigin,
	noContentResponse,
	readRefreshCookie,
} from '../lib';

async function revokeEverySession(request: NextRequest): Promise<void> {
	const authorization = request.headers.get('Authorization');
	if (authorization) {
		const result = await relayLogout(authorization);
		const expired =
			result.kind === 'failure' &&
			result.status === HTTP_STATUS_CODES.UNAUTHORIZED;
		if (!expired) return;
	}

	const refreshToken = readRefreshCookie(request);
	if (!refreshToken) return;

	// Logout needs a live access token; the refresh token minted here is revoked by that logout and never stored.
	const refreshed = await relayRefresh(refreshToken);
	if (refreshed.kind !== 'success' || !refreshed.data.accessToken) return;

	await relayLogout(`Bearer ${refreshed.data.accessToken}`);
}

export async function handleLogout(
	request: NextRequest,
): Promise<NextResponse> {
	if (!isSameOrigin(request)) return forbiddenOriginResponse();

	await revokeEverySession(request).catch(() => undefined);

	const response = noContentResponse();
	clearRefreshCookie(response);
	return response;
}
