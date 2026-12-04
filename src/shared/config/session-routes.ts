/**
 * The app's own session route handlers (`app/api/session/*`), called with a
 * same-origin `fetch`, never through the RTK base query or `API_ROUTES`. They
 * own the httpOnly refresh-token cookie and call the Relay API server to
 * server (`docs/relay/integration.md` §1).
 *
 * Kept apart from `API_ROUTES` because these paths belong to this app's
 * origin, while every `API_ROUTES` path is joined to `NEXT_PUBLIC_API_URL`.
 */
export const SESSION_ROUTES = {
	LOGIN: '/api/session/login',
	REFRESH: '/api/session/refresh',
	LOGOUT: '/api/session/logout',
} as const;
