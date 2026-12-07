import { Circle } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { fakeUuid } from '@/__tests__/fixtures';

import { NAV_ITEMS, type NavItem } from '../config';
import { activeNavHref } from './active-nav-href';

const withImportHistory: NavItem[] = [
	...NAV_ITEMS,
	{ label: 'Imports', href: ROUTING_PATH.IMPORTS.ROOT, icon: Circle },
];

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
		['a page with no entry', ROUTING_PATH.PIPELINE_DETAILS(fakeUuid()), null],
		['a path that only starts like an entry', `${ROUTING_PATH.JOBS}ite`, null],
	])('WHEN on %s THEN the active entry is %s', (_label, pathname, active) => {
		expect(activeNavHref(NAV_ITEMS, pathname)).toBe(active);
	});

	it('WHEN two entries cover the path THEN the longer one wins, whatever their order', () => {
		expect(activeNavHref(withImportHistory, '/imports/new')).toBe(
			ROUTING_PATH.IMPORTS.NEW,
		);
		expect(activeNavHref(withImportHistory, '/imports')).toBe(
			ROUTING_PATH.IMPORTS.ROOT,
		);
		expect(
			activeNavHref([...withImportHistory].reverse(), '/imports/new'),
		).toBe(ROUTING_PATH.IMPORTS.NEW);
	});
});
