import { describe, expect, it } from 'vitest';

import { productsExportFileName } from './products-export-file-name';

describe('productsExportFileName', () => {
	it('WHEN it is named THEN the name carries the UTC date, as Relay dates it', () => {
		expect(productsExportFileName(new Date('2026-12-21T23:30:00-05:00'))).toBe(
			'products-2026-12-22.csv',
		);
	});
});
