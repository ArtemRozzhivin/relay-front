'use client';

import type { ReactNode } from 'react';

export type SessionGateProps = { children: ReactNode };

export function SessionGate({ children }: SessionGateProps): ReactNode {
	return children;
}
