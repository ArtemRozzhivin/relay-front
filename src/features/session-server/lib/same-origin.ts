import type { NextRequest } from 'next/server';

export function isSameOrigin(request: NextRequest): boolean {
	const origin = request.headers.get('Origin');
	if (origin === null) return false;

	// Computed by the browser from both origins, scheme and port included, whatever the proxy did to Host.
	const fetchSite = request.headers.get('Sec-Fetch-Site');
	if (fetchSite !== null) return fetchSite === 'same-origin';

	let originHost: string;
	try {
		originHost = new URL(origin).host;
	} catch {
		return false;
	}

	// nextUrl names the address the server listens on, not the host the browser used; as in Next's
	// Server Actions check, a proxy's X-Forwarded-Host wins over Host.
	const forwardedHost = request.headers
		.get('X-Forwarded-Host')
		?.split(',')[0]
		?.trim()
		.toLowerCase();
	const host = (
		request.headers.get('Host') ?? request.nextUrl.host
	).toLowerCase();

	return originHost === (forwardedHost || host);
}
