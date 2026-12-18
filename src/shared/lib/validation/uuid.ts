import * as z from 'zod';

const uuidSchema = z.uuid();

export function isUuid(value: unknown): value is string {
	return uuidSchema.safeParse(value).success;
}

const byteToHex = (byte: number): string => byte.toString(16).padStart(2, '0');

// crypto.randomUUID needs a secure context, which a dev build on a LAN address isn't: build a v4 UUID by hand.
export function randomUuid(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

	const bytes = crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, byteToHex).join('');

	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
