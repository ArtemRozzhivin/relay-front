import type { Role } from '@/entities/session';

import type { NavItem } from '../config';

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
