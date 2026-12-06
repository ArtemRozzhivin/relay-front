'use client';

import type { ReactNode } from 'react';

export type RedirectIfSignedInProps = { children: ReactNode };

/**
 * The sign-in and register pages' guard (AUTH-11). **A pass-through slot**:
 * it renders `children` unchanged until F2.3 fills it in place, per
 * `docs/specs/session.md` → "Gate and guards" (flow §9, Return paths).
 *
 * What F2.3 makes it do: when the session status is `signed-in`,
 * `router.replace(safeReturnPath(next))`, `next` read from the URL; render
 * `children` otherwise.
 *
 * Contract (C11): `app/(auth)/layout.tsx` (F2.3) wraps the `/login` and
 * `/register` routes in it, below `SessionGate`. The page files (F2.4, F2.5)
 * don't. It takes only `children`; it reads the status from the store and
 * `next` from the URL.
 */
export function RedirectIfSignedIn({
	children,
}: RedirectIfSignedInProps): ReactNode {
	return children;
}
