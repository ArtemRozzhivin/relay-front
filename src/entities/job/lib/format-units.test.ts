import { describe, expect, it } from 'vitest';

import { formatAiCost } from './format-units';

describe('formatAiCost', () => {
	it('WHEN a cost is a fraction of a cent THEN it shows up to four decimals', () => {
		expect(formatAiCost(0.00042)).toBe('$0.0004');
	});

	it('WHEN a cost is whole cents THEN it shows them', () => {
		expect(formatAiCost(1.5)).toBe('$1.50');
	});
});
