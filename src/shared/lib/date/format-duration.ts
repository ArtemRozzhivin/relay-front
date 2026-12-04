const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/**
 * A span of time for people, in the units the rest of the app uses
 * (`"59 s"`, `"2 min"`): `"450 ms"`, `"4.2 s"`, `"12 s"`, `"3 min 5 s"`,
 * `"1 h 2 min"`. Made for a job's "Took", `finishedAt − startedAt` of its
 * last attempt only (X-TIME-01, `docs/relay/domain.md` §2).
 *
 * @param ms - The span in milliseconds.
 * @returns The span with at most two units, rounded down to the smaller one
 *   (one decimal below 10 s); `''` for a negative or non-finite span.
 */
export function formatDuration(ms: number): string {
	if (!Number.isFinite(ms) || ms < 0) return '';

	if (ms < SECOND) return `${Math.floor(ms)} ms`;

	if (ms < 10 * SECOND) {
		// One decimal while a second is a big share of the span; floor, so 9.96 s
		// never reads as "10.0 s".
		return `${Math.floor(ms / 100) / 10} s`;
	}
	if (ms < MINUTE) return `${Math.floor(ms / SECOND)} s`;

	if (ms < HOUR) {
		const minutes = Math.floor(ms / MINUTE);
		const seconds = Math.floor((ms % MINUTE) / SECOND);
		return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
	}

	const hours = Math.floor(ms / HOUR);
	const minutes = Math.floor((ms % HOUR) / MINUTE);
	return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}
