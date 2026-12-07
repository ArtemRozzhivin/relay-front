import { describe, expect, it } from 'vitest';

import { attemptsLabel } from './attempts-label';

describe('attemptsLabel — X-ATT-01', () => {
	it.each<[number, number, string]>([
		[0, 5, '0 of 5'],
		[2, 5, '2 of 5'],
		[5, 5, '5 of 5'],
		[7, 5, '5 of 5'],
		[1, 1, '1 of 1'],
	])(
		'WHEN attempts is %i of maxAttempts %i THEN it reads "%s"',
		(attempts, maxAttempts, label) => {
			expect(attemptsLabel({ attempts, maxAttempts })).toBe(label);
		},
	);
});
