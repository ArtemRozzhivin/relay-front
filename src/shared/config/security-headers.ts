import type { NextConfig } from 'next';

type HeaderRule = Awaited<
	ReturnType<NonNullable<NextConfig['headers']>>
>[number];

const CONTENT_SECURITY_POLICY = [
	"object-src 'none'",
	"base-uri 'none'",
	"form-action 'self'",
	// No page may be framed: a hidden frame could be clicked into signing out everywhere or revoking a key.
	"frame-ancestors 'none'",
].join('; ');

const EVERY_PATH = '/:path*';

export function securityHeaderRules({
	production,
}: {
	production: boolean;
}): HeaderRule[] {
	const rules: HeaderRule[] = [
		{
			source: EVERY_PATH,
			headers: [
				{ key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
				{ key: 'X-Frame-Options', value: 'DENY' },
				{ key: 'X-Content-Type-Options', value: 'nosniff' },
			],
		},
	];
	if (!production) return rules;
	return [
		...rules,
		{
			source: EVERY_PATH,
			// next start serves plain HTTP; only the HTTPS proxy in front of it can say the browser used HTTPS.
			has: [{ type: 'header', key: 'x-forwarded-proto', value: 'https' }],
			headers: [
				{
					key: 'Strict-Transport-Security',
					value: 'max-age=63072000; includeSubDomains',
				},
			],
		},
	];
}
