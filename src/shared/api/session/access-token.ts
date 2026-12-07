import { decodeJwtPayload } from '@/shared/lib';

export type AccessTokenListener = (token: string | null) => void;

type Held = {
	token: string;
	exp: number | null;
	lifetimeMs: number | null;
};

// Module memory only, never Redux, Web Storage or a cookie: the token dies with the tab.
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

	held = describe(token);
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

/** On the API's clock: never compare it with Date.now(). */
export function getAccessTokenExp(): number | null {
	return held?.exp ?? null;
}

export function getAccessTokenLifetimeMs(): number | null {
	return held?.lifetimeMs ?? null;
}
