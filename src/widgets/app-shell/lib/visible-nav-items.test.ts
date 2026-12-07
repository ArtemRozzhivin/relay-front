import { Shield } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { NAV_ITEMS, type NavItem } from '../config';
import { visibleNavItems } from './visible-nav-items';

const ADMIN_ITEM: NavItem = {
	label: 'Admin keys',
	href: ROUTING_PATH.ADMIN.API_KEYS,
	icon: Shield,
	roles: ['ADMIN'],
};

const items = [...NAV_ITEMS, ADMIN_ITEM];

describe('visibleNavItems', () => {
	it('WHEN the viewer is USER THEN an entry with roles: [ADMIN] is left out and the rest stay', () => {
		expect(visibleNavItems(items, 'USER')).toStrictEqual([...NAV_ITEMS]);
	});

	it('WHEN the viewer is ADMIN THEN every entry stays', () => {
		expect(visibleNavItems(items, 'ADMIN')).toStrictEqual(items);
	});

	it('WHEN no viewer is known THEN only entries without roles stay', () => {
		expect(visibleNavItems(items, null)).toStrictEqual([...NAV_ITEMS]);
	});

	it('WHEN an entry lists no roles at all THEN nobody sees it', () => {
		const nobody: NavItem = { ...ADMIN_ITEM, roles: [] };

		expect(visibleNavItems([nobody], 'ADMIN')).toStrictEqual([]);
	});
});
