import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { fakeUuid } from '@/__tests__/fixtures';

import { NAV_GROUPS } from '../config';
import { breadcrumbsFor } from './breadcrumbs-for';

describe('breadcrumbsFor', () => {
	it('WHEN on a job THEN the trail is Jobs, linked, then the job', () => {
		expect(
			breadcrumbsFor(ROUTING_PATH.JOB_DETAILS(fakeUuid()), NAV_GROUPS),
		).toStrictEqual([
			{ label: 'Jobs', href: ROUTING_PATH.JOBS },
			{ label: 'Job details' },
		]);
	});

	it('WHEN on a pipeline THEN the trail is Pipelines, linked, then the pipeline', () => {
		expect(
			breadcrumbsFor(ROUTING_PATH.PIPELINE_DETAILS(fakeUuid()), NAV_GROUPS),
		).toStrictEqual([
			{ label: 'Pipelines', href: ROUTING_PATH.PIPELINES },
			{ label: 'Pipeline' },
		]);
	});

	it.each([
		[ROUTING_PATH.SETTINGS.BILLING, 'Settings', 'Billing'],
		[ROUTING_PATH.SETTINGS.API_KEYS, 'Developers', 'API keys'],
	])(
		'WHEN on the settings page %s THEN the trail is its sidebar group, unlinked, then the page',
		(pathname, group, page) => {
			expect(breadcrumbsFor(pathname, NAV_GROUPS)).toStrictEqual([
				{ label: group },
				{ label: page },
			]);
		},
	);

	it.each([
		ROUTING_PATH.HOME,
		ROUTING_PATH.JOBS,
		ROUTING_PATH.IMPORTS.ROOT,
		ROUTING_PATH.IMPORTS.NEW,
		ROUTING_PATH.SETTINGS.ROOT,
		ROUTING_PATH.ADMIN.API_KEYS,
		`${ROUTING_PATH.JOB_DETAILS(fakeUuid())}/more`,
		'/no-such-page',
	])('WHEN on %s THEN there is no trail', (pathname) => {
		expect(breadcrumbsFor(pathname, NAV_GROUPS)).toStrictEqual([]);
	});
});
