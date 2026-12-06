export type CompactParams<T extends Record<string, unknown>> = {
	[K in keyof T]?: Exclude<T[K], null | undefined>;
};

export function compactParams<T extends Record<string, unknown>>(
	params: T,
): CompactParams<T> {
	const compact: Record<string, unknown> = {};

	for (const [key, value] of Object.entries(params)) {
		// The API refuses an empty value, and fetchBaseQuery would send a null cursor as "cursor=null".
		if (value === undefined || value === null || value === '') continue;
		compact[key] = value;
	}

	return compact as CompactParams<T>;
}
