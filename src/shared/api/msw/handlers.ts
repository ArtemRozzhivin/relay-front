import { http, type RequestHandler } from 'msw';

import { API_ROUTES } from '@/shared/config';

import { apiUrl, ok, page, pageWithTotal } from './relay-envelope';

// The shell's plan meter asks for billing on every dashboard page.
const FREE_BILLING = {
	plan: 'FREE',
	billingEnabled: true,
	subscription: null,
	limits: { aiProductsPerMonth: 100, products: 500, apiKeys: 1 },
	usage: {
		aiProducts: 0,
		aiResetsAt: '2027-01-01T00:00:00.000Z',
		products: 0,
		apiKeys: 0,
	},
};

// Relay answers its own clock less how long a dead letter can take to commit.
const SETTLE_MS = 8_000;

export const handlers: RequestHandler[] = [
	http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`, () =>
		ok({
			total: 0,
			byErrorCode: {
				TERMINAL_FAILURE: 0,
				ATTEMPTS_EXHAUSTED: 0,
				DELIVERY_ABANDONED: 0,
			},
			settledBefore: new Date(Date.now() - SETTLE_MS).toISOString(),
		}),
	),
	http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () => ok(pageWithTotal([]))),
	http.get(`${apiUrl}${API_ROUTES.API_KEYS.LIST}`, () => ok([])),
	http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () => ok(FREE_BILLING)),
];
