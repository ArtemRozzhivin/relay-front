import { describe, expect, it } from 'vitest';

import { jobsHref, ROUTING_PATH } from './path-routes';

const ID = '6f1c2a4e-8b3d-4e5f-9a7b-1c2d3e4f5a6b';

describe('ROUTING_PATH', () => {
	it('WHEN a screen is looked up THEN every screen in screens.md has its path', () => {
		expect(ROUTING_PATH.HOME).toBe('/');
		expect(ROUTING_PATH.LOGIN).toBe('/login');
		expect(ROUTING_PATH.REGISTER).toBe('/register');
		expect(ROUTING_PATH.JOBS).toBe('/jobs');
		expect(ROUTING_PATH.JOB_DETAILS(ID)).toBe(`/jobs/${ID}`);
		expect(ROUTING_PATH.IMPORTS.NEW).toBe('/imports/new');
		expect(ROUTING_PATH.PIPELINE_DETAILS(ID)).toBe(`/pipelines/${ID}`);
		expect(ROUTING_PATH.FAILED_JOBS).toBe('/failed');
		expect(ROUTING_PATH.PRODUCTS).toBe('/products');
		expect(ROUTING_PATH.SETTINGS.API_KEYS).toBe('/settings/api-keys');
		expect(ROUTING_PATH.SETTINGS.ROOT).toBe('/settings');
		expect(ROUTING_PATH.SETTINGS.BILLING).toBe('/settings/billing');
	});

	it('WHEN an optional screen is looked up THEN it has its path too', () => {
		expect(ROUTING_PATH.PLAYGROUND).toBe('/playground');
		expect(ROUTING_PATH.IMPORTS.ROOT).toBe('/imports');
		expect(ROUTING_PATH.ADMIN.API_KEYS).toBe('/admin/api-keys');
	});

	it('WHEN a builder gets an id with reserved characters THEN the id is encoded', () => {
		const id = '../x?y#z';
		const encoded = encodeURIComponent(id);

		expect(ROUTING_PATH.JOB_DETAILS(id)).toBe(`/jobs/${encoded}`);
		expect(ROUTING_PATH.PIPELINE_DETAILS(id)).toBe(`/pipelines/${encoded}`);
	});
});

describe('jobsHref', () => {
	it.each([{}, { status: undefined }, { status: '', type: '' }])(
		'WHEN no filter has a value (%o) THEN the link is the Jobs page alone',
		(filters) => {
			expect(jobsHref(filters)).toBe('/jobs');
		},
	);

	it('WHEN a status or a type is given THEN the link carries it under its URL name', () => {
		expect(jobsHref({ status: 'RUNNING' })).toBe('/jobs?status=RUNNING');
		expect(jobsHref({ type: 'ai.enrich' })).toBe('/jobs?type=ai.enrich');
	});

	it('WHEN both are given in any order THEN the status comes before the type', () => {
		expect(jobsHref({ type: 'MOCK', status: 'QUEUED' })).toBe(
			'/jobs?status=QUEUED&type=MOCK',
		);
	});

	it('WHEN a value holds reserved characters THEN it is encoded and reads back whole', () => {
		const type = 'a&b=c #d/?';
		const href = jobsHref({ type });

		expect(href).toBe('/jobs?type=a%26b%3Dc+%23d%2F%3F');
		expect(new URL(href, 'http://localhost').searchParams.get('type')).toBe(
			type,
		);
	});
});
