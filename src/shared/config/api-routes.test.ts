import { describe, expect, it } from 'vitest';

import { findOperation } from '../api/msw/contract-document';
import { API_MAX_PAGE_LIMIT, API_ROUTES } from './api-routes';
import { HTTP_METHODS } from './http';

const JOB_ID = '6f1c2a4e-8b3d-4e5f-9a7b-1c2d3e4f5a6b';
const UNSAFE_ID = 'a/b?c#d e';

type RouteTree = { readonly [key: string]: RouteTree | string | RouteBuilder };
type RouteBuilder = (id: string) => string;

function collectPaths(tree: RouteTree, id: string): string[] {
	return Object.values(tree).flatMap((value) => {
		if (typeof value === 'string') return [value];
		if (typeof value === 'function') return [value(id)];
		return collectPaths(value, id);
	});
}

describe('API_ROUTES', () => {
	it('WHEN every path is built THEN none has an /api prefix or a version', () => {
		const paths = collectPaths(API_ROUTES, JOB_ID);

		expect(paths.length).toBeGreaterThan(0);
		for (const path of paths) {
			expect(path).toMatch(/^\//);
			expect(path).not.toMatch(/^\/api(\/|$)/);
			expect(path).not.toMatch(/^\/v\d+\//);
		}
	});

	it('WHEN a builder gets a UUID THEN it is placed in the path unchanged', () => {
		expect(API_ROUTES.JOBS.BY_ID(JOB_ID)).toBe(`/jobs/${JOB_ID}`);
		expect(API_ROUTES.JOBS.CANCEL(JOB_ID)).toBe(`/jobs/${JOB_ID}/cancel`);
		expect(API_ROUTES.JOBS.RETRY(JOB_ID)).toBe(`/jobs/${JOB_ID}/retry`);
		expect(API_ROUTES.JOBS.ERROR_REPORT(JOB_ID)).toBe(
			`/jobs/${JOB_ID}/error-report`,
		);
		expect(API_ROUTES.PIPELINES.BY_ID(JOB_ID)).toBe(`/pipelines/${JOB_ID}`);
		expect(API_ROUTES.API_KEYS.REVOKE(JOB_ID)).toBe(
			`/api-keys/${JOB_ID}/revoke`,
		);
	});

	it('WHEN a builder gets an id with reserved characters THEN the id is encoded', () => {
		const encoded = encodeURIComponent(UNSAFE_ID);

		expect(API_ROUTES.JOBS.BY_ID(UNSAFE_ID)).toBe(`/jobs/${encoded}`);
		expect(API_ROUTES.JOBS.CANCEL(UNSAFE_ID)).toBe(`/jobs/${encoded}/cancel`);
		expect(API_ROUTES.JOBS.RETRY(UNSAFE_ID)).toBe(`/jobs/${encoded}/retry`);
		expect(API_ROUTES.JOBS.ERROR_REPORT(UNSAFE_ID)).toBe(
			`/jobs/${encoded}/error-report`,
		);
		expect(API_ROUTES.PIPELINES.BY_ID(UNSAFE_ID)).toBe(`/pipelines/${encoded}`);
		expect(API_ROUTES.API_KEYS.REVOKE(UNSAFE_ID)).toBe(
			`/api-keys/${encoded}/revoke`,
		);
		for (const path of collectPaths(API_ROUTES, UNSAFE_ID)) {
			expect(path).not.toMatch(/[?# ]/);
		}
	});

	it('WHEN the static paths are read THEN they match the API controllers', () => {
		expect(API_ROUTES.AUTH).toStrictEqual({
			REGISTER: '/auth/register',
			LOGIN: '/auth/login',
			REFRESH: '/auth/refresh',
			LOGOUT: '/auth/logout',
		});
		expect(API_ROUTES.JOBS.LIST).toBe('/jobs');
		expect(API_ROUTES.JOBS.CREATE).toBe('/jobs');
		expect(API_ROUTES.JOBS.DEAD_LETTERS).toBe('/jobs/dead-letters');
		expect(API_ROUTES.JOBS.BULK_RETRY).toBe('/jobs/retry');
		expect(API_ROUTES.PIPELINES.CREATE).toBe('/pipelines');
		expect(API_ROUTES.UPLOADS.CREATE).toBe('/uploads');
		expect(API_ROUTES.PRODUCTS.LIST).toBe('/products');
		expect(API_ROUTES.PRODUCTS.EXPORT).toBe('/products/export');
		expect(API_ROUTES.API_KEYS.LIST).toBe('/api-keys');
		expect(API_ROUTES.API_KEYS.CREATE).toBe('/api-keys');
		expect(API_ROUTES.ADMIN.API_KEYS).toStrictEqual({
			LIST: '/admin/api-keys',
			REVOKE: '/admin/api-keys/revoke',
		});
		expect(API_ROUTES.SOCKET.NAMESPACE).toBe('/events');
		expect(API_ROUTES.DOCS).toBe('/docs');
	});
});

describe('API_MAX_PAGE_LIMIT', () => {
	it.each([
		API_ROUTES.JOBS.LIST,
		API_ROUTES.JOBS.DEAD_LETTERS,
		API_ROUTES.PRODUCTS.LIST,
	])(
		'WHEN %s is listed THEN the largest limit Relay publishes for it is API_MAX_PAGE_LIMIT',
		(path) => {
			const found = findOperation(HTTP_METHODS.GET, path);
			if (!('operation' in found)) throw new Error(found.problem);
			const limit = found.operation.parameters.find(
				(parameter) => parameter.name === 'limit',
			);

			expect(limit?.schema?.maximum).toBe(API_MAX_PAGE_LIMIT);
		},
	);
});
