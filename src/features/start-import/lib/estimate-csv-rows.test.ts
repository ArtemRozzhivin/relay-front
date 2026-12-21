import { describe, expect, it } from 'vitest';

import { estimateCsvRows } from './estimate-csv-rows';

describe('estimateCsvRows', () => {
	describe('WHEN the read holds the whole file', () => {
		it('WHEN rows were counted THEN the count is exact', () => {
			expect(estimateCsvRows({ rows: 2, bytes: 34 }, true, 34)).toBe(2);
		});

		it('WHEN nothing follows the header THEN 0', () => {
			expect(estimateCsvRows({ rows: 0, bytes: 0 }, true, 0)).toBe(0);
		});
	});

	describe('WHEN the read is only the start of a larger file', () => {
		it('WHEN the rows read take a share of the bytes THEN the file holds that share of rows', () => {
			expect(estimateCsvRows({ rows: 100, bytes: 2_000 }, false, 60_000)).toBe(
				3_000,
			);
		});

		it('WHEN the scaled count is not whole THEN it is rounded', () => {
			expect(estimateCsvRows({ rows: 3, bytes: 100 }, false, 1_050)).toBe(32);
		});

		it('WHEN no row ends within the read THEN null: there is nothing to estimate from', () => {
			expect(estimateCsvRows({ rows: 0, bytes: 0 }, false, 1_000_000)).toBe(
				null,
			);
		});
	});
});
