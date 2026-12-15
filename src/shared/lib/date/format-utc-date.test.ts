import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadFormatUtcDate(timeZone: string) {
	vi.stubEnv('TZ', timeZone);
	vi.resetModules();
	const { formatUtcDate } = await import('./format-utc-date');
	return formatUtcDate;
}

describe('formatUtcDate', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it.each(['UTC', 'America/Los_Angeles', 'Asia/Tokyo'])(
		'WHEN the viewer is in %s THEN a reset at 00:00 UTC on the 1st still reads as the 1st',
		async (timeZone) => {
			const formatUtcDate = await loadFormatUtcDate(timeZone);

			expect(formatUtcDate('2027-01-01T00:00:00.000Z')).toBe('January 1, 2027');
		},
	);

	it('WHEN the instant is not a date THEN nothing is shown', async () => {
		const formatUtcDate = await loadFormatUtcDate('UTC');

		expect(formatUtcDate('soon')).toBe('');
	});
});
