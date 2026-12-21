import { describe, expect, it } from 'vitest';

import { laneBendPath } from './lane-bend-path';

describe('laneBendPath', () => {
	it('WHEN no pull is given THEN both control points stand halfway across, level with their ends', () => {
		expect(laneBendPath([0, 20], [48, 8])).toBe('M0 20C24 20 24 8 48 8');
	});

	it('WHEN the bend runs from a lane back to the middle THEN it starts on the lane', () => {
		expect(laneBendPath([0, 90], [112, 48])).toBe('M0 90C56 90 56 48 112 48');
	});

	it('WHEN a pull is given THEN the control points stand that far in from each end', () => {
		expect(laneBendPath([5, 12], [36, 5], 14)).toBe('M5 12C19 12 22 5 36 5');
		expect(laneBendPath([36, 19], [67, 12], 14)).toBe(
			'M36 19C50 19 53 12 67 12',
		);
	});

	it('WHEN the span is odd THEN the halfway control points keep their fraction', () => {
		expect(laneBendPath([0, 0], [5, 1])).toBe('M0 0C2.5 0 2.5 1 5 1');
	});
});
