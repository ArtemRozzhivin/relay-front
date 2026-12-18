import { describe, expect, it } from 'vitest';

import { serializeParams } from './serialize-params';

describe('serializeParams', () => {
	it('WHEN a value is an array THEN the parameter is repeated once per value, in order', () => {
		expect(
			serializeParams({ enrichment: ['READY', 'FAILED'], limit: 100 }),
		).toBe('enrichment=READY&enrichment=FAILED&limit=100');
	});

	it('WHEN an array holds one value THEN it is sent once, as a single value is', () => {
		expect(serializeParams({ category: ['kitchen'] })).toBe(
			serializeParams({ category: 'kitchen' }),
		);
	});

	it('WHEN an array is empty THEN the parameter is left out', () => {
		expect(serializeParams({ category: [], limit: 20 })).toBe('limit=20');
	});

	it('WHEN array values need encoding THEN each is encoded as a single value is', () => {
		expect(serializeParams({ tag: ['a b', 'x&y=z', '50%'] })).toBe(
			'tag=a+b&tag=x%26y%3Dz&tag=50%25',
		);
	});

	it.each([
		['the first page of a list', { limit: 100 }],
		['a search with spaces, % and &', { q: 'Mug 50% & more', limit: 100 }],
		[
			'a cursor with base64 padding and an ISO instant',
			{
				cursor: 'eyJza3UiOiJNVUctMDEifQ==',
				deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
			},
		],
		['text outside ASCII', { q: 'Café ☕ 東京' }],
		['numbers, 0 and booleans', { limit: 0, priceMin: 4999, dryRun: false }],
		['an undefined value', { status: undefined, type: 'ai.enrich' }],
		['null, which compactParams drops before', { cursor: null }],
		['no parameter at all', {}],
	])(
		'WHEN the params are %s THEN the query is what fetchBaseQuery made before',
		(_, params: Record<string, unknown>) => {
			const before = new URLSearchParams(
				Object.fromEntries(
					Object.entries(params)
						.filter(([, value]) => value !== undefined)
						.map(([name, value]) => [name, String(value)]),
				),
			).toString();

			expect(serializeParams(params)).toBe(before);
		},
	);
});
