import { describe, expect, it } from 'vitest';

import { compactParams } from './compact-params';

describe('compactParams', () => {
	it("WHEN values are undefined, null or '' THEN they are dropped", () => {
		expect(
			compactParams({
				status: undefined,
				cursor: null,
				type: '',
				limit: 20,
			}),
		).toStrictEqual({ limit: 20 });
	});

	it('WHEN values are 0, false or text THEN they are kept', () => {
		expect(
			compactParams({ limit: 0, dryRun: false, type: 'import.csv' }),
		).toStrictEqual({ limit: 0, dryRun: false, type: 'import.csv' });
	});

	it('WHEN the first page is asked for (cursor null) THEN no cursor is sent', () => {
		const params = compactParams({ limit: 20, cursor: null });

		expect('cursor' in params).toBe(false);
		expect(
			new URLSearchParams(params as Record<string, string>).toString(),
		).toBe('limit=20');
	});

	it('WHEN called THEN the input is left unchanged', () => {
		const input = { status: undefined, limit: 20 };

		compactParams(input);

		expect(input).toStrictEqual({ status: undefined, limit: 20 });
	});
});
