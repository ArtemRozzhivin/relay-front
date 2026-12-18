import { describe, expect, it } from 'vitest';

import { readyEnrichment } from '@/__tests__/fixtures';

import type { ProductEnrichment } from '../model/product';
import { enrichmentView } from './enrichment-view';

const view = (enrichment: ProductEnrichment) => enrichmentView({ enrichment });

describe('enrichmentView — PROD-05', () => {
	it('WHEN the enrichment is PENDING THEN "Not enriched yet", no category and no tags', () => {
		expect(view({ status: 'PENDING' })).toStrictEqual({
			state: 'pending',
			label: 'Not enriched yet',
			tone: 'waiting',
			category: null,
			tags: [],
			reason: null,
		});
	});

	it('WHEN the enrichment is READY THEN the category’s label as the badge and the tags as chips', () => {
		expect(
			view(readyEnrichment({ category: 'kitchen', tags: ['ceramic', 'mug'] })),
		).toStrictEqual({
			state: 'ready',
			label: 'Kitchen',
			tone: 'neutral',
			category: 'kitchen',
			tags: ['ceramic', 'mug'],
			reason: null,
		});
	});

	it('WHEN a READY enrichment has no tags THEN the category alone', () => {
		const result = view(readyEnrichment({ category: 'other', tags: [] }));

		expect(result.label).toBe('Other');
		expect(result.tags).toStrictEqual([]);
	});

	it('WHEN the enrichment FAILED THEN "Couldn’t categorise" with the API’s error', () => {
		expect(
			view({
				status: 'FAILED',
				error: 'category: "gadgets" is not one of the categories',
			}),
		).toStrictEqual({
			state: 'failed',
			label: "Couldn't categorise",
			tone: 'failed',
			category: null,
			tags: [],
			reason: 'category: "gadgets" is not one of the categories',
		});
	});

	it('WHEN a FAILED enrichment carries no error THEN the reason is null', () => {
		expect(view({ status: 'FAILED', error: null }).reason).toBeNull();
	});

	it('WHEN the API sends a category this build doesn’t know THEN it is shown as it is', () => {
		const result = view({
			status: 'READY',
			category: 'garden',
			tags: [],
		} as unknown as ProductEnrichment);

		expect(result.label).toBe('garden');
	});

	it('WHEN the API sends an enrichment status this build doesn’t know THEN it is shown as it is', () => {
		const result = view({ status: 'STALE' } as unknown as ProductEnrichment);

		expect(result).toStrictEqual({
			state: 'unknown',
			label: 'STALE',
			tone: 'neutral',
			category: null,
			tags: [],
			reason: null,
		});
	});
});
