import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { fakeUuid } from '@/__tests__/fixtures';

import { NAV_ITEMS } from '../config';
import { activeNavHref } from './active-nav-href';

describe('activeNavHref', () => {
	it.each<[string, string, string | null]>([
		['the overview', ROUTING_PATH.HOME, ROUTING_PATH.HOME],
		['the jobs list', ROUTING_PATH.JOBS, ROUTING_PATH.JOBS],
		['a job', ROUTING_PATH.JOB_DETAILS(fakeUuid()), ROUTING_PATH.JOBS],
		[
			'the account page',
			ROUTING_PATH.SETTINGS.ROOT,
			ROUTING_PATH.SETTINGS.ROOT,
		],
		[
			'the API keys page',
			ROUTING_PATH.SETTINGS.API_KEYS,
			ROUTING_PATH.SETTINGS.API_KEYS,
		],
		[
			'the billing page',
			ROUTING_PATH.SETTINGS.BILLING,
			ROUTING_PATH.SETTINGS.BILLING,
		],
		['the new-import page', ROUTING_PATH.IMPORTS.NEW, ROUTING_PATH.IMPORTS.NEW],
		[
			'the import history',
			ROUTING_PATH.IMPORTS.ROOT,
			ROUTING_PATH.IMPORTS.ROOT,
		],
		['the pipelines list', ROUTING_PATH.PIPELINES, ROUTING_PATH.PIPELINES],
		[
			'a pipeline',
			ROUTING_PATH.PIPELINE_DETAILS(fakeUuid()),
			ROUTING_PATH.PIPELINES,
		],
		['a page with no entry', '/no-such-page', null],
		['a path that only starts like an entry', `${ROUTING_PATH.JOBS}ite`, null],
	])('WHEN on %s THEN the active entry is %s', (_label, pathname, active) => {
		expect(activeNavHref(NAV_ITEMS, pathname)).toBe(active);
	});

	it('WHEN two entries cover the path THEN the longer one wins, whatever their order', () => {
		expect(
			activeNavHref([...NAV_ITEMS].reverse(), ROUTING_PATH.IMPORTS.NEW),
		).toBe(ROUTING_PATH.IMPORTS.NEW);
		expect(
			activeNavHref([...NAV_ITEMS].reverse(), ROUTING_PATH.SETTINGS.API_KEYS),
		).toBe(ROUTING_PATH.SETTINGS.API_KEYS);
		expect(
			activeNavHref([...NAV_ITEMS].reverse(), ROUTING_PATH.SETTINGS.BILLING),
		).toBe(ROUTING_PATH.SETTINGS.BILLING);
	});
});
