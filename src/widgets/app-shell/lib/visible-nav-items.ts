import type { Role } from '@/entities/session';

import type { NavItem } from '../config';

export function visibleNavItems(
	items: readonly NavItem[],
	role: Role | null,
): NavItem[] {
	return items.filter(
		({ roles }) => !roles || (role !== null && roles.includes(role)),
	);
}
