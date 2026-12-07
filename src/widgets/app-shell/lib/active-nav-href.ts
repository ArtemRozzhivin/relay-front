import { ROUTING_PATH } from '@/shared/config';

import type { NavItem } from '../config';

function covers(href: string, pathname: string): boolean {
	if (href === pathname) return true;
	if (href === ROUTING_PATH.HOME) return false;

	return pathname.startsWith(`${href}/`);
}

// The longest match wins, so /settings/api-keys doesn't light up /settings as well.
export function activeNavHref(
	items: readonly NavItem[],
	pathname: string,
): string | null {
	let active: string | null = null;

	for (const { href } of items) {
		if (covers(href, pathname) && href.length > (active?.length ?? -1)) {
			active = href;
		}
	}

	return active;
}
