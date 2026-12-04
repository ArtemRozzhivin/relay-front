import { createAction } from '@reduxjs/toolkit';

import type { AuthUser, SignedIn } from '@/shared/types';

export type { AuthUser, SignedIn };

/**
 * What `refreshSession()` resolves with (SESSION-08): a session (the token is
 * already in the holder), `'signed-out'` (the refresh handler answered `401`:
 * the session is over) or `'unavailable'` (any other answer, or none: try
 * again later, still signed in).
 */
export type RefreshResult = SignedIn | 'signed-out' | 'unavailable';

/**
 * Why a signed-in session ended without the user signing out here.
 *
 * - `expired` — a refresh answered `'signed-out'`; the sign-in page says
 *   "Your session has ended. Please sign in again."
 * - `signed-out-elsewhere` — another tab broadcast `signed-out`; no message.
 */
export type SessionEndReason = 'expired' | 'signed-out-elsewhere';

export type SessionEndedPayload = { reason: SessionEndReason };

/**
 * Dispatched by the session client (the base query's re-auth, the gate's
 * timers, the cross-tab channel) when a session ends on its own. It lives in
 * `shared` because those callers can't import the session entity; the session
 * slice reduces it to `signed-out` with its `endReason`, keeping the first
 * reason when it arrives twice (`docs/specs/session.md` §8).
 */
export const sessionEnded = createAction<SessionEndedPayload>(
	'session/sessionEnded',
);
