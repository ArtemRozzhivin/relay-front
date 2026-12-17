import { describe, expect, it } from 'vitest';

import { readyEnrichment } from '@/__tests__/fixtures';

import type { ProductEnrichment } from '../model/product';
import { descriptionView } from './description-view';

const GENERATED = 'A light black trail shoe with a grippy sole.';

const withGenerated = (
	generatedDescription: string | null,
): ProductEnrichment => ({ ...readyEnrichment(), generatedDescription });

describe('descriptionView', () => {
	it('WHEN the product has its own description THEN it is shown, even beside a generated one', () => {
		expect(
			descriptionView({
				description: 'Holds 350 ml.',
				enrichment: withGenerated(GENERATED),
			}),
		).toStrictEqual({ source: 'own', text: 'Holds 350 ml.' });
	});

	it('WHEN the product has no description and a READY enrichment wrote one THEN the generated one', () => {
		expect(
			descriptionView({
				description: null,
				enrichment: withGenerated(GENERATED),
			}),
		).toStrictEqual({ source: 'generated', text: GENERATED });
	});

	it('WHEN the description is only blanks THEN it counts as none, so the generated one shows', () => {
		expect(
			descriptionView({
				description: '  \n ',
				enrichment: withGenerated(GENERATED),
			}),
		).toStrictEqual({ source: 'generated', text: GENERATED });
	});

	it.each<[string, ProductEnrichment]>([
		['READY wrote nothing', withGenerated(null)],
		['PENDING', { status: 'PENDING' }],
		['FAILED', { status: 'FAILED', error: 'The reply left this product out' }],
	])(
		'WHEN the product has no description and its enrichment is %s THEN none',
		(_, enrichment) => {
			expect(descriptionView({ description: null, enrichment })).toStrictEqual({
				source: 'none',
			});
		},
	);
});
