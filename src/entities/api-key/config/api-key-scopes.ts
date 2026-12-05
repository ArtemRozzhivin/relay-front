import type { ApiKeyScope } from '../model/api-key';

/** A scope's UI name: its checkbox and its chip in the list. */
export const API_KEY_SCOPE_LABELS: Record<ApiKeyScope, string> = {
	read: 'Read',
	write: 'Write',
};

/**
 * What each scope lets a key do, beside its checkbox and in "Using your key"
 * (KEYS-06; `docs/relay/api.md` §7). A key works on jobs, pipelines, products
 * and uploads only (`relay-api/src/api-keys/api-key.guard.ts:62-70`, the
 * controllers marked `@AllowApiKeys()`); the API asks for `read` on a `GET` and
 * `write` on a `POST`, so a script that starts work and then reads it needs
 * both.
 */
export const API_KEY_SCOPE_DESCRIPTIONS: Record<ApiKeyScope, string> = {
	read: 'Read jobs, pipelines and products (the GET requests).',
	write:
		'Start, cancel and retry jobs, start pipelines and get upload slips (the POST requests).',
};

/** A key's name, after the API trims it (`relay-api/src/api-keys/api-keys.schema.ts:8`). */
export const API_KEY_NAME_MAX_LENGTH = 100;
