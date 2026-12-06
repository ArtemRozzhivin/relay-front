import type { NextRequest } from 'next/server';

export function isSameOrigin(request: NextRequest): boolean {
	return request.headers.get('Origin') === request.nextUrl.origin;
}
