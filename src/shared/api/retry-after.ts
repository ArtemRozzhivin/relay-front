// The API sends Retry-After in whole seconds only, and the session handlers pass it on unchanged.
const DELTA_SECONDS = /^\d+$/;

export function parseRetryAfter(
	value: string | null | undefined,
): number | null {
	const trimmed = value?.trim();
	return trimmed && DELTA_SECONDS.test(trimmed) ? Number(trimmed) : null;
}
