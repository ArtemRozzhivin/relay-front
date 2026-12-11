import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadFormatDate(timeZone: string) {
	vi.stubEnv('TZ', timeZone);
	vi.resetModules();
	const { formatDate } = await import('./format-date');
	return formatDate;
}

describe('formatDate', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it.each([
		['UTC', 'Dec 1, 2026'],
		['Asia/Tokyo', 'Dec 2, 2026'],
	])(
		'WHEN the viewer is in %s THEN the day is theirs: "%s"',
		async (timeZone, expected) => {
			const formatDate = await loadFormatDate(timeZone);

			expect(formatDate('2026-12-01T20:00:00.000Z')).toBe(expected);
		},
	);

	it('WHEN the value is not a date THEN an empty string', async () => {
		const formatDate = await loadFormatDate('UTC');

		expect(formatDate('not-a-date')).toBe('');
	});
});
