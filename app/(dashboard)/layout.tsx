import type { ReactNode } from 'react';

import { RequireSession } from '@/app/providers';

import { AppShell } from '@/widgets/app-shell';

export default function DashboardLayout({
	children,
}: Readonly<{
	children: ReactNode;
}>): ReactNode {
	return (
		<RequireSession>
			<AppShell>{children}</AppShell>
		</RequireSession>
	);
}
