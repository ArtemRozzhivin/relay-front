'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cva } from 'class-variance-authority';

import { selectViewer } from '@/entities/session';

import { TEST_JOB_TYPES_ENABLED } from '@/shared/config';

import { NAV_ITEMS } from '../config';
import { activeNavHref, visibleNavItems } from '../lib';

const navLinkVariants = cva(
	'flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-sidebar-ring/50 [&_svg]:size-4 [&_svg]:shrink-0',
	{
		variants: {
			active: {
				true: 'bg-sidebar-accent font-medium text-sidebar-accent-foreground',
				false:
					'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
			},
		},
	},
);

export type AppNavProps = {
	className?: string;
};

export function AppNav({ className }: AppNavProps): JSX.Element {
	const pathname = usePathname();
	const role = useSelector(selectViewer)?.role ?? null;
	const items = visibleNavItems(NAV_ITEMS, role, TEST_JOB_TYPES_ENABLED);
	const activeHref = activeNavHref(items, pathname);

	return (
		<nav aria-label="Main" className={className}>
			<ul className="flex gap-1 md:flex-col">
				{items.map(({ label, href, icon: Icon }) => {
					const isActive = href === activeHref;

					return (
						<li key={href}>
							<Link
								href={href}
								aria-current={
									isActive ? (href === pathname ? 'page' : 'true') : undefined
								}
								className={navLinkVariants({ active: isActive })}
							>
								<Icon aria-hidden="true" />
								{label}
							</Link>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
