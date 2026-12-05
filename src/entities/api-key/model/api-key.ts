/**
 * What a key may do (`docs/relay/api.md` §7; `relay-api/prisma/schema.prisma:158-161`).
 * The API asks for `read` on a `GET` and `write` on anything else, so `write`
 * doesn't include `read` (`relay-api/src/api-keys/api-key.guard.ts:20-21, 66-70`).
 */
export const API_KEY_SCOPES = ['read', 'write'] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

/**
 * A key a seller's own system uses instead of a sign-in, as its owner sees it:
 * never the secret, never its hash (`docs/relay/api.md` §7;
 * `relay-api/src/api-keys/api-keys.responses.ts:5-15`, selected at
 * `relay-api/src/api-keys/api-keys.service.ts:30-39`). Ids are UUID strings;
 * timestamps ISO-8601 in UTC.
 */
export type ApiKey = {
	id: string;
	name: string;
	/**
	 * The key's first 12 characters, `relay_` and six more: not secret. Show it
	 * with `formatKeyPrefix` (`relay_AbC123…`).
	 */
	prefix: string;
	/** At least one, each once. */
	scopes: ApiKeyScope[];
	createdAt: string;
	/** Written at most once a minute per key; `null` when never used. */
	lastUsedAt: string | null;
	/** `null` while the key works. Revoking is for good. */
	revokedAt: string | null;
};
