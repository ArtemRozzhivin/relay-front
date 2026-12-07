// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

import { isSameOrigin } from './same-origin';

// Next builds a handler's URL from the address it listens on, whatever host the browser used.
const LISTENING_URL = 'http://localhost:3001/api/session/refresh';

function request(headers: Record<string, string>): NextRequest {
	return new NextRequest(LISTENING_URL, { method: 'POST', headers });
}

describe('isSameOrigin', () => {
	it.each([
		['localhost', { Host: 'localhost:3001', Origin: 'http://localhost:3001' }],
		[
			'a LAN address',
			{ Host: '192.168.1.5:3001', Origin: 'http://192.168.1.5:3001' },
		],
		['127.0.0.1', { Host: '127.0.0.1:3001', Origin: 'http://127.0.0.1:3001' }],
		[
			'a proxy that keeps Host',
			{
				Host: 'dash.example.com',
				'X-Forwarded-Proto': 'https',
				Origin: 'https://dash.example.com',
			},
		],
		[
			'a proxy that rewrites Host and sends X-Forwarded-Host',
			{
				Host: 'localhost:3001',
				'X-Forwarded-Host': 'dash.example.com, proxy.internal',
				Origin: 'https://dash.example.com',
			},
		],
		[
			'an upper-case Host',
			{ Host: 'Dash.Example.com', Origin: 'https://dash.example.com' },
		],
	])(
		'WHEN the page is served from %s THEN its own Origin passes',
		(_label, headers) => {
			expect(isSameOrigin(request(headers))).toBe(true);
		},
	);

	it.each([
		['missing', { Host: 'localhost:3001' }],
		[
			'another site',
			{ Host: 'localhost:3001', Origin: 'https://evil.example' },
		],
		['the API', { Host: 'localhost:3001', Origin: 'http://localhost:3000' }],
		['the literal null', { Host: 'localhost:3001', Origin: 'null' }],
		[
			'a sibling subdomain',
			{ Host: 'dash.example.com', Origin: 'https://evil.example.com' },
		],
		[
			'another site, behind a proxy',
			{
				Host: 'localhost:3001',
				'X-Forwarded-Host': 'dash.example.com',
				Origin: 'https://evil.example',
			},
		],
		[
			'a later X-Forwarded-Host value',
			{
				Host: 'localhost:3001',
				'X-Forwarded-Host': 'dash.example.com, evil.example',
				Origin: 'https://evil.example',
			},
		],
	])('WHEN the Origin is %s THEN it is refused', (_label, headers) => {
		expect(isSameOrigin(request(headers))).toBe(false);
	});

	it.each([
		['same-origin', 'https://dash.example.com', true],
		['same-site', 'https://dash.example.com', false],
		['cross-site', 'https://dash.example.com', false],
		['none', 'https://dash.example.com', false],
	])(
		'WHEN the browser sends Sec-Fetch-Site: %s THEN that decides, not the hosts',
		(fetchSite, origin, expected) => {
			expect(
				isSameOrigin(
					request({
						Host: 'dash.example.com',
						Origin: origin,
						'Sec-Fetch-Site': fetchSite,
					}),
				),
			).toBe(expected);
		},
	);

	it('WHEN a proxy rewrites Host and the browser sends Sec-Fetch-Site: same-origin THEN it passes', () => {
		expect(
			isSameOrigin(
				request({
					Host: 'localhost:3001',
					Origin: 'https://dash.example.com',
					'Sec-Fetch-Site': 'same-origin',
				}),
			),
		).toBe(true);
	});

	it('WHEN an http page on the same host posts and the browser sends Sec-Fetch-Site THEN it is refused', () => {
		expect(
			isSameOrigin(
				request({
					Host: 'dash.example.com',
					Origin: 'http://dash.example.com',
					'Sec-Fetch-Site': 'same-site',
				}),
			),
		).toBe(false);
	});

	it('WHEN Sec-Fetch-Site says same-origin but no Origin is sent THEN it is refused', () => {
		expect(
			isSameOrigin(
				request({ Host: 'localhost:3001', 'Sec-Fetch-Site': 'same-origin' }),
			),
		).toBe(false);
	});

	it('WHEN a proxy sends X-Forwarded-Host THEN the upstream Host no longer counts as the app', () => {
		expect(
			isSameOrigin(
				request({
					Host: '127.0.0.1:3001',
					'X-Forwarded-Host': 'dash.example.com',
					Origin: 'http://127.0.0.1:3001',
				}),
			),
		).toBe(false);
	});

	it('WHEN the request carries no Host header THEN the URL host stands in for it', () => {
		expect(isSameOrigin(request({ Origin: 'http://localhost:3001' }))).toBe(
			true,
		);
	});
});
