import type { ReactNode } from 'react';

import { RedirectIfSignedIn } from '@/app/providers';

import { AuthShell } from '@/widgets/auth-shell';

export default function AuthLayout({
	children,
}: Readonly<{
	children: ReactNode;
}>): ReactNode {
	return (
		<RedirectIfSignedIn>
			<AuthShell>{children}</AuthShell>
		</RedirectIfSignedIn>
	);
}
