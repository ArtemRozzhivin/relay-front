/** An account's role (`docs/relay/api.md` §2). Only `ADMIN` sees admin screens. */
export type AuthRole = 'USER' | 'ADMIN';

/**
 * The signed-in account as every session path can know it: decoded from the
 * access token (`sub`, `email`, `role`) or taken from a sign-in's answer.
 */
export type AuthUser = {
	id: string;
	email: string;
	role: AuthRole;
};

/**
 * What the session handlers answer on success, bare (L6,
 * `docs/specs/session.md` → The route handlers). The refresh token never
 * appears here. `createdAt` comes only with a sign-in: refresh decodes the
 * user from the token, which doesn't carry it (M7).
 *
 * Server-safe, so `features/session-server` answers exactly this shape.
 */
export type SignedIn = {
	accessToken: string;
	user: AuthUser & { createdAt?: string };
};
