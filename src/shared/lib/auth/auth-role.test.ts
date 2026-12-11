import { describe, expect, it } from 'vitest';

import { AUTH_ROLES } from '@/shared/types';

import { isAuthRole } from './auth-role';

describe('isAuthRole', () => {
	it.each(AUTH_ROLES)('WHEN the value is %s THEN it is a role', (role) => {
		expect(isAuthRole(role)).toBe(true);
	});

	it.each(['admin', '', 'toString', null, undefined, 1, { role: 'USER' }])(
		'WHEN the value is %o THEN it is no role',
		(value) => {
			expect(isAuthRole(value)).toBe(false);
		},
	);
});
