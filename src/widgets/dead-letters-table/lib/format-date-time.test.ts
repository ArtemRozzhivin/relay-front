import { describe, expect, it } from 'vitest';

import { formatDateTime } from './format-date-time';

describe('formatDateTime', () => {
	it('WHEN given an instant THEN it names the date, the time to the second and the time zone', () => {
		const iso = '2026-12-01T09:00:04.750Z';
		const expected = new Date(iso).toLocaleString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit',
			second: '2-digit',
			timeZoneName: 'short',
		});

		expect(formatDateTime(iso)).toBe(expected);
		expect(formatDateTime(iso)).toMatch(/2026/);
	});

	it('WHEN the value is not a date THEN an empty string', () => {
		expect(formatDateTime('not-a-date')).toBe('');
	});
});
