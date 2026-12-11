// Long enough for an Argon2 check under load; short enough that a hung API doesn't hold every tab's refresh lock.
export const RELAY_AUTH_TIMEOUT_MS = 10_000;

// A browser deadline under the handler's would cut its answer off, and a refresh cut off never stores its Set-Cookie.
const HANDLER_MARGIN_MS = 5_000;

export const REFRESH_CLIENT_TIMEOUT_MS =
	RELAY_AUTH_TIMEOUT_MS + HANDLER_MARGIN_MS;

// The logout handler may call the API three times in a row: logout, refresh, logout.
export const SIGN_OUT_CLIENT_TIMEOUT_MS =
	3 * RELAY_AUTH_TIMEOUT_MS + HANDLER_MARGIN_MS;

// A refresh holding the lock gives it up within its own deadline; a holder past that is stuck.
export const SIGN_IN_LOCK_WAIT_MS = REFRESH_CLIENT_TIMEOUT_MS;

// Sign-out must finish in the browser even behind a stuck holder, so it stops waiting when a sign-in would.
export const SIGN_OUT_LOCK_WAIT_MS = SIGN_IN_LOCK_WAIT_MS;
