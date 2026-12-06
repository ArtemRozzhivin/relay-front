import { http, type RequestHandler } from 'msw';

import { API_ROUTES } from '@/shared/config';

import { apiUrl, ok, page } from './relay-envelope';

/**
 * The default MSW handlers: a new, empty account. The account's list reads
 * answer an empty first page (`GET /api-keys` an empty array), in Relay's
 * envelope, on the app's base URL (T0-14).
 *
 * Nothing else has a default: a mutation, a single item or a session route
 * without a handler fails the test (`src/__tests__/setup.ts`). A test gives
 * its own answers with `server.use(...)`, which win over these and are reset
 * after each test.
 */
export const handlers: RequestHandler[] = [
	http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.API_KEYS.LIST}`, () => ok([])),
];
