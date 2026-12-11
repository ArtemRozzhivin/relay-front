import type { JSX, ReactNode } from 'react';
import Link from 'next/link';

import { IncompleteSignOutNotice } from '@/features/sign-out';

import { ROUTING_PATH } from '@/shared/config';
import { Container, Text, ThemeToggle } from '@/shared/ui';

import { AppNav } from './app-nav';
import { ConnectionBadge } from './connection-badge';
import { SignOutAnnouncer } from './sign-out-announcer';
import { UserMenu } from './user-menu';

const CONTENT_ID = 'main-content';

export type AppShellProps = {
	children: ReactNode;
};

export function AppShell({ children }: AppShellProps): JSX.Element {
	return (
		<div className="flex min-h-screen flex-col md:flex-row">
			<a
				href={`#${CONTENT_ID}`}
				className="sr-only rounded-md bg-background text-sm font-medium text-foreground shadow-card focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2"
			>
				Skip to content
			</a>
			<aside className="relative border-b border-sidebar-border bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:flex md:h-screen md:w-56 md:shrink-0 md:flex-col md:border-r md:border-b-0">
				<div className="flex h-14 shrink-0 items-center px-5">
					<Link
						href={ROUTING_PATH.HOME}
						className="rounded-md focus-visible:outline-sidebar-ring"
					>
						<Text as="span" size="lg" className="font-semibold">
							Relay
						</Text>
					</Link>
				</div>
				<AppNav className="px-3 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain" />
			</aside>
			<div className="flex min-w-0 flex-1 flex-col">
				<header className="flex min-h-14 flex-wrap items-center justify-end-safe gap-3 border-b border-border px-6 py-2">
					<ConnectionBadge />
					<ThemeToggle />
					<UserMenu />
				</header>
				{/* One for every sign-out control in the tab: a control's own "Signing out…" isn't read out. */}
				<SignOutAnnouncer />
				<Container>
					<IncompleteSignOutNotice className="mt-6" />
				</Container>
				<div id={CONTENT_ID} tabIndex={-1} className="outline-none">
					{children}
				</div>
			</div>
		</div>
	);
}
