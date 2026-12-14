import { describe, expect, it } from 'vitest';

import { failedCountView } from './failed-count-view';

describe('failedCountView', () => {
	it.each([
		[1, false, '1', 'failed job'],
		[2, false, '2', 'failed jobs'],
		[100, false, '100', 'failed jobs'],
		[100, true, '100+', 'failed jobs'],
	])(
		'WHEN %d dead letters are loaded and more to load is %s THEN "%s %s"',
		(count, hasMore, value, noun) => {
			expect(failedCountView(count, hasMore)).toStrictEqual({ value, noun });
		},
	);
});
