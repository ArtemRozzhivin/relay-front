'use client';

import type { ReactNode } from 'react';

export type RequireSessionProps = { children: ReactNode };

export function RequireSession({ children }: RequireSessionProps): ReactNode {
	return children;
}
