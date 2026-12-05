/**
 * A key's `prefix` as the list shows it: `relay_AbC123…` (KEYS-01;
 * `docs/relay/api.md` §7). The ellipsis says the key goes on: the prefix is
 * only its first 12 characters, never the secret.
 */
export function formatKeyPrefix(prefix: string): string {
	return `${prefix}…`;
}
