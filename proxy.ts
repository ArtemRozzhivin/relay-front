import type { NextRequest, NextResponse } from 'next/server';

import { handleProxy } from '@/features/session-server';

export function proxy(request: NextRequest): NextResponse {
	return handleProxy(request);
}

// An inline literal: Next reads the matcher statically, and a re-exported config fails the build.
export const config = {
	matcher:
		'/((?!login(?:/|$)|register(?:/|$)|opengraph-image(?:/|$)|api/|_next/|samples/|.*\\..*).*)',
};
