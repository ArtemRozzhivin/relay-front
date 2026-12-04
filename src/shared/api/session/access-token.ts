import { decodeJwtPayload } from '@/shared/lib';

/** Hears every change of the held access token: the new one, or `null`. */
export type AccessTokenListener = (token: string | null) => void;

type Held = {
	token: string;
	exp: number | null;
	lifetimeMs: number | null;
};

// The access token lives here, in this module's memory, and nowhere else: not
// in the Redux store, Web Storage, a cookie or a URL (SESSION-01). It dies
// with the tab; the refresh cookie brings a new one.
let held: Held | null = null;
const listeners = new Set<AccessTokenListener>();

const readClaim = (
	payload: Readonly<Record<string, unknown>>,
	name: string,
) => {
	const value = payload[name];
	return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

function describe(token: string): Held {
	const payload = decodeJwtPayload(token);
	const exp = payload ? readClaim(payload, 'exp') : null;
	const iat = payload ? readClaim(payload, 'iat') : null;
	const lifetimeMs =
		exp !== null && iat !== null && exp > iat ? (exp - iat) * 1000 : null;

	return { token, exp, lifetimeMs };
}

function notify(token: string | null): void {
	// A snapshot, so a listener that unsubscribes while being called doesn't
	// skip the next one.
	for (const listener of [...listeners]) {
		try {
			listener(token);
		} catch (error) {
			// One broken listener must not stop the others or the caller (a
			// refresh mid-request); rethrown on its own so it still surfaces.
			queueMicrotask(() => {
				throw error;
			});
		}
	}
}

/**
 * The access token for `Authorization: Bearer`, read by the base query and
 * the socket's `auth` on every request and handshake (SESSION-11).
 *
 * @returns The held token, or `null` when signed out or not yet known.
 */
export function getAccessToken(): string | null {
	return held?.token ?? null;
}

/**
 * Holds a new access token (a sign-in, a refresh) and tells every subscriber,
 * synchronously, when it differs from the held one. The session entity and
 * `refreshSession` write here; `shared` can't import the entity, so the holder
 * lives in `@/shared/api` (SESSION-10).
 *
 * @param token - The access JWT from the API. An empty string clears the
 *   holder instead.
 */
export function setAccessToken(token: string): void {
	if (token === '') {
		clearAccessToken();
		return;
	}
	if (held?.token === token) return;

	held = describe(token);
	notify(token);
}

/**
 * Drops the access token (sign-out, a session that ended) and tells every
 * subscriber with `null`. Does nothing when nothing is held.
 */
export function clearAccessToken(): void {
	if (held === null) return;

	held = null;
	notify(null);
}

/**
 * Calls `listener` on every later change of the token: a new token, or
 * `null` once cleared. Not called with the current value.
 *
 * The session gate uses it to learn of every new token whoever refreshed, and
 * counts the token's lifetime from that moment, the tab's receipt
 * (`docs/specs/session.md` §4).
 *
 * @returns A function that unsubscribes.
 */
export function subscribeAccessToken(
	listener: AccessTokenListener,
): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/**
 * The held token's `exp` claim, in seconds since the epoch **on the API's
 * clock**. Never compare it with `Date.now()`: the browser's clock may be off
 * by any amount. Time a refresh from `getAccessTokenLifetimeMs()`, counted
 * from when the token was received (CCR-W1a-9).
 *
 * @returns `exp`, or `null` when nothing is held or the claim can't be read.
 */
export function getAccessTokenExp(): number | null {
	return held?.exp ?? null;
}

/**
 * How long the held token lives, `(exp − iat) × 1000`: both claims are the
 * API's clock, so their difference holds on any browser clock.
 *
 * @returns Milliseconds, or `null` when nothing is held or either claim is
 *   missing or unreadable.
 */
export function getAccessTokenLifetimeMs(): number | null {
	return held?.lifetimeMs ?? null;
}
