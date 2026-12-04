/** `params` with every `undefined`, `null` and `''` value left out. */
export type CompactParams<T extends Record<string, unknown>> = {
	[K in keyof T]?: Exclude<T[K], null | undefined>;
};

/**
 * Drops the values a Relay query string must not carry, so build every
 * `params` through it.
 *
 * The API's query schemas are strict: an empty value (`?status=`) is a `400`,
 * and `fetchBaseQuery` drops only `undefined` — it sends `null` as the text
 * `cursor=null` (spike F0.5), which the API refuses as a bad cursor.
 *
 * @param params - The query values, some possibly unset.
 * @returns A new object without the `undefined`, `null` and `''` entries;
 *   `0` and `false` are kept. The input is not changed.
 */
export function compactParams<T extends Record<string, unknown>>(
	params: T,
): CompactParams<T> {
	const compact: Record<string, unknown> = {};

	for (const [key, value] of Object.entries(params)) {
		if (value === undefined || value === null || value === '') continue;
		compact[key] = value;
	}

	return compact as CompactParams<T>;
}
