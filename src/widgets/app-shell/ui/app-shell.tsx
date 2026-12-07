import type { JSX, ReactNode } from 'react';
import Link from 'next/link';

import { IncompleteSignOutNotice } from '@/features/sign-out';

import { ROUTING_PATH } from '@/shared/config';
import { Container, Text, ThemeToggle } from '@/shared/ui';

import { AppNav } from './app-nav';
import { ConnectionBadge } from './connection-badge';
import { UserMenu } from './user-menu';

export type AppShellProps = {
	children: ReactNode;
};

export function AppShell({ children }: AppShellProps): JSX.Element {
	return (
		<div className="flex min-h-screen flex-col md:flex-row">
			<aside className="border-b border-sidebar-border bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-r md:border-b-0">
				<div className="flex h-14 items-center px-5">
					<Link
						href={ROUTING_PATH.HOME}
						className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-sidebar-ring/50"
					>
						<Text as="span" size="lg" className="font-semibold">
							Relay
						</Text>
					</Link>
				</div>
				<AppNav className="overflow-x-auto px-3 pb-3" />
			</aside>
			<div className="flex min-w-0 flex-1 flex-col">
				<header className="flex h-14 items-center justify-end gap-3 border-b border-border px-6">
					<ConnectionBadge />
					<ThemeToggle />
					<UserMenu />
				</header>
				<Container>
					<IncompleteSignOutNotice className="mt-6" />
				</Container>
				{children}
			</div>
		</div>
	);
}
