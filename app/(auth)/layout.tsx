import type { ReactNode } from 'react';

import { RedirectIfSignedIn } from '@/app/providers';

export default function AuthLayout({
	children,
}: Readonly<{
	children: ReactNode;
}>): ReactNode {
	return <RedirectIfSignedIn>{children}</RedirectIfSignedIn>;
}
