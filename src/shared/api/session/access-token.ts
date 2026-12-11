import { decodeJwtPayload, readNumericClaim } from '@/shared/lib';

export type AccessTokenListener = (token: string | null) => void;

type Held = {
	token: string;
	lifetimeMs: number | null;
	sub: string | null;
};

// Module memory only, never Redux, Web Storage or a cookie: the token dies with the tab.
let held: Held | null = null;
// A token after none, or another account's, starts a session; a refresh of the same one only rotates it.
let generation = 0;
const listeners = new Set<AccessTokenListener>();

function describe(token: string): Held {
	const payload = decodeJwtPayload(token);
	const exp = payload ? readNumericClaim(payload, 'exp') : null;
	const iat = payload ? readNumericClaim(payload, 'iat') : null;
	const lifetimeMs =
		exp !== null && iat !== null && exp > iat ? (exp - iat) * 1000 : null;
	const sub = typeof payload?.sub === 'string' ? payload.sub : null;

	return { token, lifetimeMs, sub };
}

function notify(token: string | null): void {
	// A snapshot, so a listener that unsubscribes mid-loop doesn't skip the next one.
	for (const listener of [...listeners]) {
		try {
			listener(token);
		} catch (error) {
			// Rethrown later, so one broken listener can't stop the others or the caller.
			queueMicrotask(() => {
				throw error;
			});
		}
	}
}

export function getAccessToken(): string | null {
	return held?.token ?? null;
}

export function setAccessToken(token: string): void {
	if (token === '') {
		clearAccessToken();
		return;
	}
	if (held?.token === token) return;

	const next = describe(token);
	if (held === null || held.sub !== next.sub) generation += 1;
	held = next;
	notify(token);
}

export function clearAccessToken(): void {
	if (held === null) return;

	held = null;
	notify(null);
}

export function subscribeAccessToken(
	listener: AccessTokenListener,
): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function getAccessTokenLifetimeMs(): number | null {
	return held?.lifetimeMs ?? null;
}

export function getSessionGeneration(): number {
	return generation;
}
