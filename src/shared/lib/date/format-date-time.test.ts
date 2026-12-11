import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadFormatDateTime(timeZone: string) {
	vi.stubEnv('TZ', timeZone);
	vi.resetModules();
	const { formatDateTime } = await import('./format-date-time');
	return formatDateTime;
}

describe('formatDateTime', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it.each([
		['UTC', 'Dec 1, 2026, 9:00:00 AM UTC'],
		['Asia/Tokyo', 'Dec 1, 2026, 6:00:00 PM GMT+9'],
		['America/New_York', 'Dec 1, 2026, 4:00:00 AM EST'],
	])(
		'WHEN the viewer is in %s THEN the moment shows in their time zone, named: "%s"',
		async (timeZone, expected) => {
			const formatDateTime = await loadFormatDateTime(timeZone);

			expect(formatDateTime('2026-12-01T09:00:00.000Z')).toBe(expected);
		},
	);

	it('WHEN the value is not a date THEN an empty string', async () => {
		const formatDateTime = await loadFormatDateTime('UTC');

		expect(formatDateTime('not-a-date')).toBe('');
	});
});
