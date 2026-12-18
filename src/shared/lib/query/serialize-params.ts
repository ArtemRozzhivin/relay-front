// Relay takes several values as a repeated parameter and refuses the comma list URLSearchParams makes of an array.
export function serializeParams(params: Record<string, unknown>): string {
	const query = new URLSearchParams();

	for (const [name, value] of Object.entries(params)) {
		if (value === undefined) continue;
		const values: unknown[] = Array.isArray(value) ? value : [value];
		for (const item of values) query.append(name, String(item));
	}

	return query.toString();
}
