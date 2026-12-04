/** A JWT's claims, unchecked: read each one with a type guard. */
export type JwtPayload = Readonly<Record<string, unknown>>;

function decodeBase64Url(segment: string): string {
	const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
	const padded = base64.padEnd(
		base64.length + ((4 - (base64.length % 4)) % 4),
		'=',
	);
	const binary = atob(padded);
	const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));

	// `fatal` turns bytes that aren't UTF-8 into an error instead of U+FFFD.
	return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/**
 * Reads a JWT's payload **without verifying its signature**. Only for tokens
 * that came straight from the Relay API, which verifies every use: the result
 * is display data (who is signed in, the token's lifetime), never a reason to
 * trust a request (`docs/specs/session.md` → Security & privacy).
 *
 * Server-safe (`atob` and `TextDecoder` exist in browsers and Node), so the
 * session handlers use it too.
 *
 * @param token - A compact JWS, `header.payload.signature`.
 * @returns The payload's claims, or `null` when the token doesn't have three
 *   parts, the payload isn't base64url, UTF-8 or JSON, or isn't a JSON object.
 *   Never throws.
 */
export function decodeJwtPayload(token: string): JwtPayload | null {
	if (typeof token !== 'string') return null;

	const parts = token.split('.');
	if (parts.length !== 3 || parts[1] === '') return null;

	try {
		const payload: unknown = JSON.parse(decodeBase64Url(parts[1]));
		if (
			typeof payload !== 'object' ||
			payload === null ||
			Array.isArray(payload)
		) {
			return null;
		}
		return payload as JwtPayload;
	} catch {
		return null;
	}
}
