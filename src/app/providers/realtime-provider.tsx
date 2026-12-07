'use client';

import type { ReactNode } from 'react';

export type RealtimeProviderProps = { children: ReactNode };

export function RealtimeProvider({
	children,
}: RealtimeProviderProps): ReactNode {
	return children;
}
