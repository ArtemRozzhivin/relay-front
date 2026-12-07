import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { withNext } from './with-next';

describe('withNext', () => {
	it('WHEN next is a safe path with a query THEN it is appended, encoded', () => {
		expect(withNext(ROUTING_PATH.REGISTER, '/failed?type=AI_ENRICH')).toBe(
			'/register?next=%2Ffailed%3Ftype%3DAI_ENRICH',
		);
	});

	it.each([
		['absent', null],
		['empty', ''],
		['the home page', '/'],
		['another host', '//evil.com'],
		['a route handler', '/api/session/logout'],
	])('WHEN next is %s THEN the bare path', (_label, next) => {
		expect(withNext(ROUTING_PATH.REGISTER, next)).toBe('/register');
	});
});
