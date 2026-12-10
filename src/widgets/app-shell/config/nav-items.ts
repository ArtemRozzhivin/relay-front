import {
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
} from 'lucide-react';

import type { Role } from '@/entities/session';

import { ROUTING_PATH } from '@/shared/config';

export type NavItem = {
	label: string;
	href: string;
	icon: LucideIcon;
	roles?: readonly Role[];
	testJobTypesOnly?: true;
};

export const NAV_ITEMS: readonly NavItem[] = [
	{ label: 'Overview', href: ROUTING_PATH.HOME, icon: LayoutDashboard },
	{ label: 'Jobs', href: ROUTING_PATH.JOBS, icon: ListChecks },
	{ label: 'New import', href: ROUTING_PATH.IMPORTS.NEW, icon: Upload },
	{ label: 'Imports', href: ROUTING_PATH.IMPORTS.ROOT, icon: History },
	{ label: 'Failed jobs', href: ROUTING_PATH.FAILED_JOBS, icon: TriangleAlert },
	{ label: 'Products', href: ROUTING_PATH.PRODUCTS, icon: Package },
	{
		label: 'Playground',
		href: ROUTING_PATH.PLAYGROUND,
		icon: FlaskConical,
		testJobTypesOnly: true,
	},
	{ label: 'API keys', href: ROUTING_PATH.SETTINGS.API_KEYS, icon: KeyRound },
	{ label: 'Account', href: ROUTING_PATH.SETTINGS.ROOT, icon: UserRound },
	{
		label: 'Admin · API keys',
		href: ROUTING_PATH.ADMIN.API_KEYS,
		icon: Shield,
		roles: ['ADMIN'],
	},
];
