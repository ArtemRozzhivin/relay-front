import { describe, expect, it } from 'vitest';

import { formatCount, formatShownCount, nounFor } from './format-number';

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

describe('nounFor', () => {
	const JOB = { one: 'job', other: 'jobs' };

	it.each([
		[0, 'jobs'],
		[1, 'job'],
		[2, 'jobs'],
		[100, 'jobs'],
	])('WHEN the count is %d THEN "%s"', (count, expected) => {
		expect(nounFor(count, JOB)).toBe(expected);
	});
});

describe('formatShownCount', () => {
	const JOB = { one: 'job', other: 'jobs' };

	it.each([
		[0, false, 'No jobs to show.'],
		[1, false, '1 job shown.'],
		[20, true, '20 jobs shown, more to load.'],
		[1_200, false, '1,200 jobs shown.'],
	])(
		'WHEN %d rows are loaded and more to load is %s THEN "%s"',
		(count, hasMore, expected) => {
			expect(formatShownCount(count, hasMore, JOB)).toBe(expected);
		},
	);
});
