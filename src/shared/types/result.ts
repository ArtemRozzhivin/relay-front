import type { RelayError } from './relay-error';

/**
 * What a mutation hook resolves with instead of throwing (L2): the data on
 * success, the normalised error on failure. The caller branches on `ok`.
 */
export type Result<T> =
	{ ok: true; data: T } | { ok: false; error: RelayError };
