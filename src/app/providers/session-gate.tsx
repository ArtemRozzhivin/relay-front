'use client';

import type { ReactNode } from 'react';

export type SessionGateProps = { children: ReactNode };

/**
 * The start-up session gate (SHELL-05, SHELL-06). **A pass-through slot**: it
 * renders `children` unchanged until F2.3 fills it in place, per
 * `docs/specs/session.md` → "Gate and guards" (flow §3, §4 and §8).
 *
 * What F2.3 makes it do: show `PageLoading` while the session status is
 * `unknown`; call `refreshSession()` once per tab (a module-level guard, so
 * Strict Mode's second effect never spends a second refresh token); dispatch
 * `signedIn`, `signedOut` or `startupUnavailable` from the answer; on
 * `unavailable` show "Can't reach Relay. Check your connection." with Retry;
 * then follow every new token from the holder, schedule the proactive
 * refresh, and listen on the session channel.
 *
 * Contract (C11): `AppProvider` mounts it exactly once, inside the Redux
 * `Provider` and `ModalProvider` and around `RealtimeProvider`; `ModalRenderer`
 * and the Toaster sit outside it. It takes only `children`. Once filled, it
 * never renders `children` on the server or before the start-up refresh
 * settles, which is what lets route content read nuqs or `useSearchParams`
 * without its own `<Suspense>`. Until then it does render them on the server,
 * so such a reader needs a `<Suspense>` boundary of its own.
 */
export function SessionGate({ children }: SessionGateProps): ReactNode {
	return children;
}
