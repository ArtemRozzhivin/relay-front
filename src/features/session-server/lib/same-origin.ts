import type { NextRequest } from 'next/server';

// nextUrl names the address the server listens on (localhost, 0.0.0.0), not the host the browser used:
// compare with the Host header instead, as Next's own Server Actions check does.
export function isSameOrigin(request: NextRequest): boolean {
	const origin = request.headers.get('Origin');
	if (origin === null) return false;

	let originHost: string;
	try {
		originHost = new URL(origin).host;
	} catch {
		return false;
	}

	const forwardedHost = request.headers
		.get('X-Forwarded-Host')
		?.split(',')[0]
		?.trim()
		.toLowerCase();
	const host = (
		request.headers.get('Host') ?? request.nextUrl.host
	).toLowerCase();

	return originHost === host || originHost === forwardedHost;
}
