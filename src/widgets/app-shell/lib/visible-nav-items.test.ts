import { Circle, Shield } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { NAV_ITEMS, type NavItem } from '../config';
import { visibleNavItems } from './visible-nav-items';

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

const items = [...EVERYONE_ITEMS, ADMIN_ITEM];

describe('visibleNavItems', () => {
	it('WHEN the viewer is USER THEN an entry with roles: [ADMIN] is left out and the rest stay', () => {
		expect(visibleNavItems(items, 'USER')).toStrictEqual(EVERYONE_ITEMS);
	});

	it('WHEN the viewer is ADMIN THEN every entry stays', () => {
		expect(visibleNavItems(items, 'ADMIN')).toStrictEqual(items);
	});

	it('WHEN no viewer is known THEN only entries without roles stay', () => {
		expect(visibleNavItems(items, null)).toStrictEqual(EVERYONE_ITEMS);
	});

	it('WHEN an entry lists no roles at all THEN nobody sees it', () => {
		const nobody: NavItem = { ...ADMIN_ITEM, roles: [] };

		expect(visibleNavItems([nobody], 'ADMIN')).toStrictEqual([]);
	});

	it('WHEN the real entries are filtered THEN the admin API keys page is listed for ADMIN only', () => {
		const hrefs = (role: 'USER' | 'ADMIN' | null) =>
			visibleNavItems(NAV_ITEMS, role).map(({ href }) => href);

		expect(hrefs('ADMIN')).toContain(ROUTING_PATH.ADMIN.API_KEYS);
		expect(hrefs('USER')).not.toContain(ROUTING_PATH.ADMIN.API_KEYS);
		expect(hrefs(null)).not.toContain(ROUTING_PATH.ADMIN.API_KEYS);
		expect(hrefs('USER')).toHaveLength(NAV_ITEMS.length - 1);
	});

	it('WHEN the real entries are filtered THEN the playground is listed for USER and ADMIN alike', () => {
		const hrefs = (role: 'USER' | 'ADMIN') =>
			visibleNavItems(NAV_ITEMS, role).map(({ href }) => href);

		expect(hrefs('USER')).toContain(ROUTING_PATH.PLAYGROUND);
		expect(hrefs('ADMIN')).toContain(ROUTING_PATH.PLAYGROUND);
	});
});
