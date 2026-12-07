'use client';

import type { ReactNode } from 'react';

export type RedirectIfSignedInProps = { children: ReactNode };

export function RedirectIfSignedIn({
	children,
}: RedirectIfSignedInProps): ReactNode {
	return children;
}
