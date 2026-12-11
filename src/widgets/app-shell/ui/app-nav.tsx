'use client';

import { type JSX, useId, useState } from 'react';
import { useSelector } from 'react-redux';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cva } from 'class-variance-authority';
import { Menu, X } from 'lucide-react';

import { selectViewer } from '@/entities/session';

import { TEST_JOB_TYPES_ENABLED } from '@/shared/config';
import { cn } from '@/shared/lib';
import { Button } from '@/shared/ui';

import { NAV_ITEMS } from '../config';
import { activeNavHref, visibleNavItems } from '../lib';

const navLinkVariants = cva(
	'flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap transition-colors focus-visible:-outline-offset-2 focus-visible:outline-sidebar-ring [&_svg]:size-4 [&_svg]:shrink-0',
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
	const listId = useId();
	// Holds the path it was opened on, so any navigation closes it, Back and Forward included.
	const [openOn, setOpenOn] = useState<string | null>(null);
	const isOpen = openOn === pathname;

	return (
		<nav aria-label="Main" className={className}>
			<Button
				type="button"
				variant="outline"
				color="secondary"
				size="sm"
				aria-expanded={isOpen}
				aria-controls={listId}
				onClick={() => setOpenOn(isOpen ? null : pathname)}
				className="absolute top-3 right-5 md:hidden"
			>
				{isOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
				Menu
			</Button>
			<ul
				id={listId}
				className={cn(
					'flex-col gap-1 pb-3 md:flex',
					isOpen ? 'flex' : 'hidden',
				)}
			>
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
								onClick={() => setOpenOn(null)}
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
