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
import { Button, Text } from '@/shared/ui';

import { NAV_GROUPS } from '../config';
import { activeNavHref, visibleNavGroups } from '../lib';
import { useFailedJobsCount } from '../model';

const navLinkVariants = cva(
	'flex h-8 items-center gap-2.5 rounded-sm px-2.5 text-body-sm whitespace-nowrap transition-colors focus-visible:-outline-offset-2 focus-visible:outline-sidebar-ring [&_svg]:size-4 [&_svg]:shrink-0',
	{
		variants: {
			active: {
				true: 'bg-sidebar-accent font-medium text-sidebar-accent-foreground',
				false:
					'text-sidebar-foreground hover:bg-accent [&_svg]:text-muted-foreground',
			},
		},
	},
);

function FailedCount({ count }: { count: string }): JSX.Element {
	return (
		<>
			<span className="sr-only">, </span>
			<span className="ms-auto rounded-sm bg-status-failed px-1.5 text-body-xs font-medium text-status-failed-foreground tabular-nums">
				{count}
			</span>
		</>
	);
}

export type AppNavProps = {
	className?: string;
};

export function AppNav({ className }: AppNavProps): JSX.Element {
	const pathname = usePathname();
	const role = useSelector(selectViewer)?.role ?? null;
	const groups = visibleNavGroups(NAV_GROUPS, role, TEST_JOB_TYPES_ENABLED);
	const activeHref = activeNavHref(
		groups.flatMap(({ items }) => items),
		pathname,
	);
	const failedCount = useFailedJobsCount();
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
				className="absolute top-3 right-4 md:hidden"
			>
				{isOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
				Menu
			</Button>
			<div
				id={listId}
				className={cn(
					'flex-col gap-5 pt-1 pb-4 md:flex',
					isOpen ? 'flex' : 'hidden',
				)}
			>
				{groups.map((group, index) => {
					const labelId = `${listId}-group-${index}`;

					return (
						<div key={group.label ?? index} className="flex flex-col gap-1">
							{group.label === null ? null : (
								<Text
									as="span"
									id={labelId}
									size="xs"
									variant="secondary"
									className="px-2.5 font-medium"
								>
									{group.label}
								</Text>
							)}
							<ul
								aria-labelledby={group.label === null ? undefined : labelId}
								className="flex flex-col gap-px"
							>
								{group.items.map(
									({ label, href, icon: Icon, showsFailedCount }) => {
										const isActive = href === activeHref;

										return (
											<li key={href}>
												<Link
													href={href}
													aria-current={
														isActive
															? href === pathname
																? 'page'
																: 'true'
															: undefined
													}
													className={navLinkVariants({ active: isActive })}
													onClick={() => setOpenOn(null)}
												>
													<Icon aria-hidden="true" />
													{label}
													{showsFailedCount && failedCount !== null ? (
														<FailedCount count={failedCount} />
													) : null}
												</Link>
											</li>
										);
									},
								)}
							</ul>
						</div>
					);
				})}
			</div>
		</nav>
	);
}
