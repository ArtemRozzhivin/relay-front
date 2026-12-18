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

export const handlers: RequestHandler[] = [
	http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () => ok(pageWithTotal([]))),
	http.get(`${apiUrl}${API_ROUTES.API_KEYS.LIST}`, () => ok([])),
	http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () => ok(FREE_BILLING)),
];
