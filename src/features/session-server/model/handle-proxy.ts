import { type NextRequest, NextResponse } from 'next/server';

import { ROUTING_PATH } from '@/shared/config';
import { withReturnPath } from '@/shared/lib';

import { readRefreshCookie } from '../lib';

// Checks only that the cookie exists: refreshing here would spend the single-use token and lose the new one.
export function handleProxy(request: NextRequest): NextResponse {
	if (readRefreshCookie(request)) return NextResponse.next();

	const { pathname, search } = request.nextUrl;
	const login = new URL(
		withReturnPath(ROUTING_PATH.LOGIN, pathname + search),
		request.url,
	);

	return NextResponse.redirect(login);
}
