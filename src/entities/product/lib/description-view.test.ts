import { describe, expect, it } from 'vitest';

import { readyEnrichment } from '@/__tests__/fixtures';

import type { ProductEnrichment } from '../model/product';
import { descriptionView } from './description-view';

const GENERATED = 'A light black trail shoe with a grippy sole.';

describe('descriptionView', () => {
	it('WHEN the product has its own description THEN it is shown, even beside a generated one', () => {
		expect(
			descriptionView({
				description: 'Holds 350 ml.',
				enrichment: readyEnrichment({ generatedDescription: GENERATED }),
			}),
		).toStrictEqual({ source: 'own', text: 'Holds 350 ml.' });
	});

	it('WHEN the product has no description and a READY enrichment wrote one THEN the generated one', () => {
		expect(
			descriptionView({
				description: null,
				enrichment: readyEnrichment({ generatedDescription: GENERATED }),
			}),
		).toStrictEqual({ source: 'generated', text: GENERATED });
	});

	it('WHEN the description is only blanks THEN it counts as none, so the generated one shows', () => {
		expect(
			descriptionView({
				description: '  \n ',
				enrichment: readyEnrichment({ generatedDescription: GENERATED }),
			}),
		).toStrictEqual({ source: 'generated', text: GENERATED });
	});

	it('WHEN a description has blank lines around it THEN they are left out', () => {
		expect(
			descriptionView({
				description: '\n Holds 350 ml.\n\n',
				enrichment: readyEnrichment(),
			}),
		).toStrictEqual({ source: 'own', text: 'Holds 350 ml.' });
	});

	it('WHEN the AI’s description holds characters a reader can’t see THEN they are dropped, and one made only of them counts as none', () => {
		expect(
			descriptionView({
				description: null,
				enrichment: readyEnrichment({
					generatedDescription: 'A black\u200B\u202E mug.\u{E0041}',
				}),
			}),
		).toStrictEqual({ source: 'generated', text: 'A black mug.' });
		expect(
			descriptionView({
				description: null,
				enrichment: readyEnrichment({
					generatedDescription: '\u200B\u{E0041}\u2066',
				}),
			}),
		).toStrictEqual({ source: 'none' });
	});

	it.each<[string, ProductEnrichment]>([
		['READY wrote nothing', readyEnrichment({ generatedDescription: null })],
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
