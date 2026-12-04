import { describe, expect, it } from 'vitest';

import { API_ROUTES } from './api-routes';
import { SESSION_ROUTES } from './session-routes';

describe('SESSION_ROUTES', () => {
	it('WHEN read THEN every path is a same-origin /api/session handler', () => {
		expect(SESSION_ROUTES).toStrictEqual({
			LOGIN: '/api/session/login',
			REFRESH: '/api/session/refresh',
			LOGOUT: '/api/session/logout',
		});
	});

	it('WHEN compared with API_ROUTES THEN no session path is a Relay API path', () => {
		const apiAuthPaths: string[] = Object.values(API_ROUTES.AUTH);

		for (const path of Object.values(SESSION_ROUTES)) {
			expect(apiAuthPaths).not.toContain(path);
		}
	});
});
