import { describe, expect, it } from 'vitest';

import { inSequence } from './sequence';

describe('inSequence', () => {
	it('WHEN called more times than it has items THEN it gives them in order, then the last one every time', () => {
		const next = inSequence(['first', 'second', 'last']);

		expect([next(), next(), next(), next(), next()]).toEqual([
			'first',
			'second',
			'last',
			'last',
			'last',
		]);
	});

	it('WHEN two sequences share the items THEN each keeps its own place', () => {
		const items = [1, 2];
		const one = inSequence(items);
		const other = inSequence(items);

		expect([one(), one(), other()]).toEqual([1, 2, 1]);
	});
});
