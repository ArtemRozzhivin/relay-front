import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { withNext } from './with-next';

describe('withNext', () => {
	it('WHEN next is a safe path with a query THEN it is appended, encoded', () => {
		expect(
			withNext(ROUTING_PATH.LOGIN, `${ROUTING_PATH.JOBS}?status=FAILED`),
		).toBe('/login?next=%2Fjobs%3Fstatus%3DFAILED');
	});

	it.each([
		['absent', null],
		['empty', ''],
		['the home page', '/'],
		['another host', '//evil.com'],
		['a route handler', '/api/session/logout'],
	])('WHEN next is %s THEN the bare path', (_label, next) => {
		expect(withNext(ROUTING_PATH.LOGIN, next)).toBe('/login');
	});
});
