import type { Role } from '@/entities/session';

import type { NavGroup, NavItem } from '../config';

export function visibleNavItems(
	items: readonly NavItem[],
	role: Role | null,
	testJobTypesEnabled: boolean,
): NavItem[] {
	return items.filter(
		({ roles, testJobTypesOnly }) =>
			(!roles || (role !== null && roles.includes(role))) &&
			(!testJobTypesOnly || testJobTypesEnabled),
	);
}

export function visibleNavGroups(
	groups: readonly NavGroup[],
	role: Role | null,
	testJobTypesEnabled: boolean,
): NavGroup[] {
	return groups
		.map((group) => ({
			...group,
			items: visibleNavItems(group.items, role, testJobTypesEnabled),
		}))
		.filter(({ items }) => items.length > 0);
}
