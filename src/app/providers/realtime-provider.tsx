'use client';

import type { ReactNode } from 'react';

export type RealtimeProviderProps = { children: ReactNode };

/**
 * The tab's one socket (SHELL-06, RT-01). **A pass-through slot**: it renders
 * `children` unchanged until F3.4 fills it in place, per
 * `docs/specs/realtime.md` → Provider (the lifecycle in Flow §1–§5 and the
 * batcher rules are the frozen C8 contract it follows).
 *
 * What F3.4 makes it do: while the session is `signed-in`, create the socket
 * with `createRelaySocket()` and one invalidation batcher, listen on the
 * socket and its Manager, dispatch the socket-status actions, on every
 * `connect` call `batcher.flush(['Job', 'Pipeline', 'Product'])`, and on
 * `job.updated` run the entity reactions and schedule the tags they return;
 * when the session leaves `signed-in`, dispose the batcher, disconnect,
 * remove every listener and dispatch `socketClosed()`.
 *
 * Contract (C11): `AppProvider` mounts it exactly once, inside `SessionGate`
 * and the Redux `Provider`, so there is one socket per tab. It takes only
 * `children` and always renders them unchanged: the socket is a side effect,
 * never a gate.
 */
export function RealtimeProvider({
	children,
}: RealtimeProviderProps): ReactNode {
	return children;
}
