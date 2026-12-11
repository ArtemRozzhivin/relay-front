import type { NextRequest, NextResponse } from 'next/server';

import { decodeJwtPayload, readNumericClaim } from '@/shared/lib';

import { REFRESH_COOKIE_NAME, SECURE_REFRESH_COOKIE_NAME } from '../config';

// Safari refuses Secure cookies on http://localhost, so only production gets Secure and the __Host- name.
const isSecure = (): boolean => process.env.NODE_ENV === 'production';

const cookieName = (): string =>
	isSecure() ? SECURE_REFRESH_COOKIE_NAME : REFRESH_COOKIE_NAME;

function cookieAttributes() {
	return {
		httpOnly: true,
		sameSite: 'lax',
		path: '/',
		secure: isSecure(),
	} as const;
}

function secondsUntilExpiry(token: string): number | null {
	const claims = decodeJwtPayload(token);
	const exp = claims ? readNumericClaim(claims, 'exp') : null;
	if (exp === null) return null;

	const seconds = Math.floor(exp - Date.now() / 1000);
	return seconds > 0 ? seconds : null;
}

export function readRefreshCookie(request: NextRequest): string | null {
	return request.cookies.get(cookieName())?.value || null;
}

export function setRefreshCookie(
	response: NextResponse,
	refreshToken: string,
): void {
	const maxAge = secondsUntilExpiry(refreshToken);

	// Without a usable exp it lasts the browser session (Max-Age=0 would delete it); the API still refuses an expired token.
	response.cookies.set(cookieName(), refreshToken, {
		...cookieAttributes(),
		...(maxAge === null ? {} : { maxAge }),
	});
}

// Next's cookies.delete drops HttpOnly, SameSite and Secure, so the attributes are set by hand.
export function clearRefreshCookie(response: NextResponse): void {
	response.cookies.set(cookieName(), '', {
		...cookieAttributes(),
		maxAge: 0,
	});
}
