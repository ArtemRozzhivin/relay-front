import { describe, expect, it } from 'vitest';

import { formatDuration } from './format-duration';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

describe('formatDuration', () => {
	it.each([
		[0, '0 ms'],
		[450, '450 ms'],
		[999.9, '999 ms'],
		[SECOND, '1 s'],
		[4200, '4.2 s'],
		[9960, '9.9 s'],
		[12 * SECOND + 700, '12 s'],
		[59 * SECOND + 999, '59 s'],
		[MINUTE, '1 min'],
		[3 * MINUTE + 5 * SECOND, '3 min 5 s'],
		[59 * MINUTE + 59 * SECOND, '59 min 59 s'],
		[HOUR, '1 h'],
		[HOUR + 2 * MINUTE + 30 * SECOND, '1 h 2 min'],
		[26 * HOUR, '26 h'],
	])('WHEN the span is %d ms THEN "%s"', (ms, expected) => {
		expect(formatDuration(ms)).toBe(expected);
	});

	it.each([[-1], [Number.NaN], [Number.POSITIVE_INFINITY]])(
		'WHEN the span is %d THEN an empty string',
		(ms) => {
			expect(formatDuration(ms)).toBe('');
		},
	);
});
