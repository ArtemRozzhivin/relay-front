export type JwtPayload = Readonly<Record<string, unknown>>;

function decodeBase64Url(segment: string): string {
	const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
	const padded = base64.padEnd(
		base64.length + ((4 - (base64.length % 4)) % 4),
		'=',
	);
	const binary = atob(padded);
	const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));

	return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/** Doesn't verify the signature: display data only, never a reason to trust a request. */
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
