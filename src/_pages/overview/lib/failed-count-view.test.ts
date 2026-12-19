import { describe, expect, it } from 'vitest';

import { cappedCount, failedCountView } from './failed-count-view';

describe('cappedCount', () => {
	it.each([
		[0, false, '0'],
		[7, false, '7'],
		[100, false, '100'],
		[100, true, '100+'],
	])(
		'WHEN %d items are loaded and more to load is %s THEN "%s"',
		(count, hasMore, shown) => {
			expect(cappedCount(count, hasMore)).toBe(shown);
		},
	);
});

describe('failedCountView', () => {
	it.each([
		[1, false, '1', 'failed job', 'it'],
		[2, false, '2', 'failed jobs', 'them'],
		[100, false, '100', 'failed jobs', 'them'],
		[100, true, '100+', 'failed jobs', 'them'],
	])(
		'WHEN %d dead letters are loaded and more to load is %s THEN "%s %s", retried as "%s"',
		(count, hasMore, value, noun, pronoun) => {
			expect(failedCountView(count, hasMore)).toStrictEqual({
				value,
				noun,
				pronoun,
			});
		},
	);
});
