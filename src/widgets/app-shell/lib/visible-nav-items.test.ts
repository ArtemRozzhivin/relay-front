import { Circle, FlaskConical, Shield } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { NAV_GROUPS, NAV_ITEMS, type NavItem } from '../config';
import { visibleNavGroups, visibleNavItems } from './visible-nav-items';

const EVERYONE_ITEMS: NavItem[] = [
	{ label: 'Overview', href: ROUTING_PATH.HOME, icon: Circle },
	{ label: 'Jobs', href: ROUTING_PATH.JOBS, icon: Circle },
];

const ADMIN_ITEM: NavItem = {
	label: 'Admin keys',
	href: ROUTING_PATH.ADMIN.API_KEYS,
	icon: Shield,
	roles: ['ADMIN'],
};

const TEST_JOBS_ITEM: NavItem = {
	label: 'Test jobs',
	href: ROUTING_PATH.PLAYGROUND,
	icon: FlaskConical,
	testJobTypesOnly: true,
};

const items = [...EVERYONE_ITEMS, ADMIN_ITEM];

describe('visibleNavItems', () => {
	it('WHEN the viewer is USER THEN an entry with roles: [ADMIN] is left out and the rest stay', () => {
		expect(visibleNavItems(items, 'USER', true)).toStrictEqual(EVERYONE_ITEMS);
	});

	it('WHEN the viewer is ADMIN THEN every entry stays', () => {
		expect(visibleNavItems(items, 'ADMIN', true)).toStrictEqual(items);
	});

	it('WHEN no viewer is known THEN only entries without roles stay', () => {
		expect(visibleNavItems(items, null, true)).toStrictEqual(EVERYONE_ITEMS);
	});

	it('WHEN an entry lists no roles at all THEN nobody sees it', () => {
		const nobody: NavItem = { ...ADMIN_ITEM, roles: [] };

		expect(visibleNavItems([nobody], 'ADMIN', true)).toStrictEqual([]);
	});

	it('WHEN test job types are on THEN a testJobTypesOnly entry stays for every viewer', () => {
		const withTestJobs = [...EVERYONE_ITEMS, TEST_JOBS_ITEM];

		expect(visibleNavItems(withTestJobs, 'USER', true)).toStrictEqual(
			withTestJobs,
		);
		expect(visibleNavItems(withTestJobs, null, true)).toStrictEqual(
			withTestJobs,
		);
	});

	it('WHEN test job types are off THEN a testJobTypesOnly entry is left out, even for ADMIN, and the rest stay', () => {
		const withTestJobs = [...items, TEST_JOBS_ITEM];

		expect(visibleNavItems(withTestJobs, 'ADMIN', false)).toStrictEqual(items);
		expect(visibleNavItems(withTestJobs, 'USER', false)).toStrictEqual(
			EVERYONE_ITEMS,
		);
	});

	it('WHEN the real entries are filtered THEN the admin API keys page is listed for ADMIN only', () => {
		const hrefs = (role: 'USER' | 'ADMIN' | null) =>
			visibleNavItems(NAV_ITEMS, role, true).map(({ href }) => href);

		expect(hrefs('ADMIN')).toContain(ROUTING_PATH.ADMIN.API_KEYS);
		expect(hrefs('USER')).not.toContain(ROUTING_PATH.ADMIN.API_KEYS);
		expect(hrefs(null)).not.toContain(ROUTING_PATH.ADMIN.API_KEYS);
		expect(hrefs('USER')).toHaveLength(NAV_ITEMS.length - 1);
	});

	it('WHEN the real entries are filtered with test job types on THEN the playground is listed for USER and ADMIN alike', () => {
		const hrefs = (role: 'USER' | 'ADMIN') =>
			visibleNavItems(NAV_ITEMS, role, true).map(({ href }) => href);

		expect(hrefs('USER')).toContain(ROUTING_PATH.PLAYGROUND);
		expect(hrefs('ADMIN')).toContain(ROUTING_PATH.PLAYGROUND);
	});

	it('WHEN the real entries are filtered with test job types off THEN the playground alone is left out, for USER and ADMIN alike', () => {
		const hrefs = (role: 'USER' | 'ADMIN', testJobTypes: boolean) =>
			visibleNavItems(NAV_ITEMS, role, testJobTypes).map(({ href }) => href);

		expect(hrefs('USER', false)).toStrictEqual(
			hrefs('USER', true).filter((href) => href !== ROUTING_PATH.PLAYGROUND),
		);
		expect(hrefs('ADMIN', false)).toStrictEqual(
			hrefs('ADMIN', true).filter((href) => href !== ROUTING_PATH.PLAYGROUND),
		);
	});
});

describe('visibleNavGroups', () => {
	const labels = (role: 'USER' | 'ADMIN', testJobTypes: boolean) =>
		visibleNavGroups(NAV_GROUPS, role, testJobTypes).map(({ label }) => label);

	it('WHEN the viewer is USER THEN the Admin group, left with no entry, is dropped', () => {
		expect(labels('USER', true)).toStrictEqual([
			null,
			'Catalogue',
			'Developers',
			'Settings',
		]);
	});

	it('WHEN the viewer is ADMIN THEN the Admin group comes last', () => {
		expect(labels('ADMIN', true).at(-1)).toBe('Admin');
	});

	it('WHEN test job types are off THEN Developers keeps API keys alone', () => {
		const developers = visibleNavGroups(NAV_GROUPS, 'USER', false).find(
			({ label }) => label === 'Developers',
		);

		expect(developers?.items.map(({ href }) => href)).toStrictEqual([
			ROUTING_PATH.SETTINGS.API_KEYS,
		]);
	});
});
