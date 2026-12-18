import {
	CreditCard,
	FlaskConical,
	History,
	KeyRound,
	LayoutDashboard,
	ListChecks,
	type LucideIcon,
	Package,
	Shield,
	TriangleAlert,
	Upload,
	UserRound,
	Workflow,
} from 'lucide-react';

import type { Role } from '@/entities/session';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

export type NavItem = {
	label: string;
	href: string;
	icon: LucideIcon;
	roles?: readonly Role[];
	testJobTypesOnly?: true;
	showsFailedCount?: true;
};

export type NavGroup = {
	label: string | null;
	items: readonly NavItem[];
};

export const NAV_GROUPS: readonly NavGroup[] = [
	{
		label: null,
		items: [
			{
				label: PAGE_TITLES.HOME,
				href: ROUTING_PATH.HOME,
				icon: LayoutDashboard,
			},
			{
				label: PAGE_TITLES.PIPELINES,
				href: ROUTING_PATH.PIPELINES,
				icon: Workflow,
			},
			{ label: PAGE_TITLES.JOBS, href: ROUTING_PATH.JOBS, icon: ListChecks },
			{
				label: PAGE_TITLES.FAILED_JOBS,
				href: ROUTING_PATH.FAILED_JOBS,
				icon: TriangleAlert,
				showsFailedCount: true,
			},
		],
	},
	{
		label: 'Catalogue',
		items: [
			{
				label: PAGE_TITLES.PRODUCTS,
				href: ROUTING_PATH.PRODUCTS,
				icon: Package,
			},
			{
				label: PAGE_TITLES.IMPORTS.ROOT,
				href: ROUTING_PATH.IMPORTS.ROOT,
				icon: History,
			},
			{
				label: PAGE_TITLES.IMPORTS.NEW,
				href: ROUTING_PATH.IMPORTS.NEW,
				icon: Upload,
			},
		],
	},
	{
		label: 'Developers',
		items: [
			{
				label: PAGE_TITLES.PLAYGROUND,
				href: ROUTING_PATH.PLAYGROUND,
				icon: FlaskConical,
				testJobTypesOnly: true,
			},
			{
				label: PAGE_TITLES.SETTINGS.API_KEYS,
				href: ROUTING_PATH.SETTINGS.API_KEYS,
				icon: KeyRound,
			},
		],
	},
	{
		label: 'Settings',
		items: [
			{
				label: PAGE_TITLES.SETTINGS.BILLING,
				href: ROUTING_PATH.SETTINGS.BILLING,
				icon: CreditCard,
			},
			{
				label: PAGE_TITLES.SETTINGS.ROOT,
				href: ROUTING_PATH.SETTINGS.ROOT,
				icon: UserRound,
			},
		],
	},
	{
		label: 'Admin',
		items: [
			{
				label: PAGE_TITLES.ADMIN.API_KEYS,
				href: ROUTING_PATH.ADMIN.API_KEYS,
				icon: Shield,
				roles: ['ADMIN'],
			},
		],
	},
];

export const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap(
	({ items }) => items,
);
