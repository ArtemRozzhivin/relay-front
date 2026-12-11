import { describe, expect, it } from 'vitest';

import { parseRetryAfter } from './retry-after';

describe('parseRetryAfter', () => {
	it.each([
		['7', 7],
		[' 30 ', 30],
		['0', 0],
	])('WHEN the header is %o THEN %i seconds', (value, seconds) => {
		expect(parseRetryAfter(value)).toBe(seconds);
	});

	it.each([null, undefined, '', '-1', '1.5', 'Wed, 21 Oct 2015 07:28:00 GMT'])(
		'WHEN the header is %o THEN null',
		(value) => {
			expect(parseRetryAfter(value)).toBeNull();
		},
	);
});
