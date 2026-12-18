'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/shared/lib';

import { NAV_GROUPS } from '../config';
import { breadcrumbsFor } from '../lib';

type BreadcrumbsProps = {
	className?: string;
};

export function Breadcrumbs({
	className,
}: BreadcrumbsProps): JSX.Element | null {
	const crumbs = breadcrumbsFor(usePathname(), NAV_GROUPS);

	if (crumbs.length === 0) return null;

	return (
		<nav aria-label="Breadcrumb" className={cn('min-w-0', className)}>
			<ol className="flex min-w-0 items-center gap-2 text-body-sm">
				{crumbs.map(({ label, href }, index) => {
					const isCurrent = index === crumbs.length - 1;

					return (
						<li key={label} className="flex min-w-0 items-center gap-2">
							{index === 0 ? null : (
								<span aria-hidden="true" className="text-muted-foreground">
									/
								</span>
							)}
							{isCurrent ? (
								<span
									aria-current="page"
									className="truncate font-medium text-foreground"
								>
									{label}
								</span>
							) : href === undefined ? (
								<span className="text-muted-foreground">{label}</span>
							) : (
								<Link
									href={href}
									className="rounded-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
								>
									{label}
								</Link>
							)}
						</li>
					);
				})}
			</ol>
		</nav>
	);
}
