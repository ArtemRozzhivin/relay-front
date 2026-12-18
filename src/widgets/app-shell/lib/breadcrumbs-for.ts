import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

import {
	type Crumb,
	JOB_PARENT,
	type NavGroup,
	PIPELINE_PARENT,
} from '../config';

const isOneLevelUnder = (prefix: string, pathname: string): boolean =>
	pathname.startsWith(prefix) &&
	pathname.length > prefix.length &&
	!pathname.slice(prefix.length).includes('/');

const SETTINGS_PREFIX = `${ROUTING_PATH.SETTINGS.ROOT}/`;

export function breadcrumbsFor(
	pathname: string,
	groups: readonly NavGroup[],
): Crumb[] {
	if (isOneLevelUnder(ROUTING_PATH.JOB_DETAILS(''), pathname)) {
		return [JOB_PARENT, { label: PAGE_TITLES.JOB_DETAILS }];
	}
	if (isOneLevelUnder(ROUTING_PATH.PIPELINE_DETAILS(''), pathname)) {
		return [PIPELINE_PARENT, { label: PAGE_TITLES.PIPELINE_DETAILS }];
	}
	// A settings page sits under the sidebar group that lists it, so the two never disagree.
	if (isOneLevelUnder(SETTINGS_PREFIX, pathname)) {
		for (const group of groups) {
			const item = group.items.find(({ href }) => href === pathname);
			if (item && group.label !== null) {
				return [{ label: group.label }, { label: item.label }];
			}
		}
	}
	return [];
}
