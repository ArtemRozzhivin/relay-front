'use client';

import type { ReactNode } from 'react';

export type RequireSessionProps = { children: ReactNode };

/**
 * The dashboard's route guard (SHELL-07). **A pass-through slot**: it renders
 * `children` unchanged until F2.3 fills it in place, per
 * `docs/specs/session.md` → "Gate and guards" (flow §9, Return paths).
 *
 * What F2.3 makes it do: when the session status is `signed-out`,
 * `router.replace('/login?next=' + encodeURIComponent(pathname + search))`;
 * render `children` only while signed in.
 *
 * Contract (C11): the dashboard layout (`app/(dashboard)/layout.tsx`, F2.7)
 * wraps its content in it, below `SessionGate`. It takes only `children`; it
 * reads the status from the store and the route from `next/navigation`.
 */
export function RequireSession({ children }: RequireSessionProps): ReactNode {
	return children;
}
