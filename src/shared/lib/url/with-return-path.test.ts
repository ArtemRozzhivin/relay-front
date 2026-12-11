import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { withReturnPath, withSafeReturnPath } from './with-return-path';

describe('withReturnPath', () => {
	it.each([
		[
			'a path with a query',
			'/failed?type=AI_ENRICH&code=TIMEOUT',
			'/login?next=%2Ffailed%3Ftype%3DAI_ENRICH%26code%3DTIMEOUT',
		],
		['the home page', '/', '/login?next=%2F'],
		[
			'an encoded value',
			'/products?q=a%20b',
			'/login?next=%2Fproducts%3Fq%3Da%2520b',
		],
	])(
		'WHEN the return path is %s THEN it is appended as next, encoded',
		(_label, returnPath, url) => {
			expect(withReturnPath(ROUTING_PATH.LOGIN, returnPath)).toBe(url);
		},
	);

	it('WHEN the URL is read back THEN next is the return path, unchanged', () => {
		const returnPath = "/jobs?status=FAILED&type=AI_ENRICH#it's (1)";
		const url = new URL(
			withReturnPath(ROUTING_PATH.LOGIN, returnPath),
			'http://relay.test',
		);

		expect(url.searchParams.get('next')).toBe(returnPath);
	});
});

describe('withSafeReturnPath', () => {
	it.each([
		[
			ROUTING_PATH.REGISTER,
			'/failed?type=AI_ENRICH',
			'/register?next=%2Ffailed%3Ftype%3DAI_ENRICH',
		],
		[
			ROUTING_PATH.LOGIN,
			`${ROUTING_PATH.JOBS}?status=FAILED`,
			'/login?next=%2Fjobs%3Fstatus%3DFAILED',
		],
	])(
		'WHEN next is a safe path THEN %s carries it, encoded',
		(path, next, url) => {
			expect(withSafeReturnPath(path, next)).toBe(url);
		},
	);

	it.each([
		['absent', null],
		['empty', ''],
		['the home page', '/'],
		['another host', '//evil.com'],
		['a route handler', '/api/session/logout'],
	])('WHEN next is %s THEN the bare path', (_label, next) => {
		expect(withSafeReturnPath(ROUTING_PATH.REGISTER, next)).toBe('/register');
	});
});
