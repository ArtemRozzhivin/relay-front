import { describe, expect, it } from 'vitest';

import { formatCount } from './format-number';

describe('formatCount', () => {
	it.each([
		[0, '0'],
		[999, '999'],
		[12_345, '12,345'],
		[1_000_000, '1,000,000'],
	])('WHEN the count is %d THEN "%s"', (value, expected) => {
		expect(formatCount(value)).toBe(expected);
	});
});
