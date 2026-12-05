import type { AuthRole, AuthUser } from '@/shared/types';

export type { SessionEndReason } from '@/shared/api';

/**
 * An account's role (`docs/relay/api.md` §2; `relay-api/prisma/schema.prisma:11-14`).
 * In the dashboard it only decides what the navigation shows (SHELL-04): the
 * API enforces it.
 */
export type Role = AuthRole;

/**
 * The signed-in account (SESSION-18). After a sign-in, the API's `User`:
 * `createdAt` included. After a reload or a refresh, only `{ id, email, role }`
 * decoded from the access token, which carries no `createdAt` (M7), so show
 * it only when present (ACCT-01). The role follows every refresh.
 */
export type Viewer = AuthUser & { createdAt?: string };

/**
 * Where the tab's session stands (`docs/specs/session.md` → States &
 * transitions):
 *
 * - `unknown` — the start-up refresh hasn't answered yet: a full-page loader.
 * - `signed-in` — a token is in the holder and `viewer` is set.
 * - `signed-out` — no session: the sign-in page, with `endReason` when it ended
 *   on its own.
 * - `unavailable` — the start-up refresh got no usable answer: "Can't reach
 *   Relay" with Retry. Never the sign-in page (SESSION-14).
 */
export const SESSION_STATUSES = [
	'unknown',
	'signed-in',
	'signed-out',
	'unavailable',
] as const;

export type SessionStatus = (typeof SESSION_STATUSES)[number];
