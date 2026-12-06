import { type NextRequest, NextResponse } from 'next/server';

import { ROUTING_PATH } from '@/shared/config';

import { readRefreshCookie } from '../lib';

// Checks only that the cookie exists: refreshing here would spend the single-use token and lose the new one.
export function handleProxy(request: NextRequest): NextResponse {
	if (readRefreshCookie(request)) return NextResponse.next();

	const { pathname, search } = request.nextUrl;
	const login = new URL(ROUTING_PATH.LOGIN, request.url);
	login.search = `?next=${encodeURIComponent(pathname + search)}`;

	return NextResponse.redirect(login);
}
