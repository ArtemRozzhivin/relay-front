import { type NextRequest, NextResponse } from 'next/server';

import { ROUTING_PATH } from '@/shared/config';
import { withReturnPath } from '@/shared/lib';

import { readRefreshCookie } from '../lib';

// Browsers too old to send Sec-Fetch-Mode can't be told apart, so every request of theirs is treated as one.
function isPageLoad(request: NextRequest): boolean {
	const mode = request.headers.get('sec-fetch-mode');
	return mode === null || mode === 'navigate';
}

// Checks only that the cookie exists: refreshing here would spend the single-use token and lose the new one.
export function handleProxy(request: NextRequest): NextResponse {
	if (readRefreshCookie(request)) return NextResponse.next();
	// A redirected RSC fetch strands a tab still signed in from memory on /login; RequireSession guards it instead.
	if (!isPageLoad(request)) return NextResponse.next();

	const { pathname, search } = request.nextUrl;
	const login = new URL(
		withReturnPath(ROUTING_PATH.LOGIN, pathname + search),
		request.url,
	);

	return NextResponse.redirect(login);
}
