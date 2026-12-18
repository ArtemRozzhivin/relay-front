import { http, type RequestHandler } from 'msw';

import { API_ROUTES } from '@/shared/config';

import { apiUrl, ok, page, pageWithTotal } from './relay-envelope';

export const handlers: RequestHandler[] = [
	http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, () => ok(page([]))),
	http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () => ok(pageWithTotal([]))),
	http.get(`${apiUrl}${API_ROUTES.API_KEYS.LIST}`, () => ok([])),
];
