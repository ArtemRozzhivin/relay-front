import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatDateTime } from './format-date-time';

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
		(timeZone, expected) => {
			vi.stubEnv('TZ', timeZone);

			expect(formatDateTime('2026-12-01T09:00:00.000Z')).toBe(expected);
		},
	);

	it('WHEN the value is not a date THEN an empty string', () => {
		expect(formatDateTime('not-a-date')).toBe('');
	});
});
