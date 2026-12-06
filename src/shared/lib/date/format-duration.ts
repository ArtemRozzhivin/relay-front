const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

export function formatDuration(ms: number): string {
	if (!Number.isFinite(ms) || ms < 0) return '';

	if (ms < SECOND) return `${Math.floor(ms)} ms`;

	if (ms < 10 * SECOND) {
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
