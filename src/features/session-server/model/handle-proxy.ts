import { type NextRequest, NextResponse } from 'next/server';

import { ROUTING_PATH } from '@/shared/config';
import { withReturnPath } from '@/shared/lib';

import { readRefreshCookie } from '../lib';

function isPageLoad(request: NextRequest): boolean {
	const mode = request.headers.get('sec-fetch-mode');
	if (mode !== null) return mode === 'navigate';
	// Old browsers and insecure origins send no Fetch Metadata; the router's RSC fetch sends Accept */*.
	return request.headers.get('accept')?.includes('text/html') ?? false;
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
