import type { RelayError } from './relay-error';

export type Result<T> =
	{ ok: true; data: T } | { ok: false; error: RelayError };
