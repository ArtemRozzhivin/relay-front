import type { Product } from '../model/product';

export type DescriptionView =
	| { source: 'own'; text: string }
	| { source: 'generated'; text: string }
	| { source: 'none' };

const filled = (text: string | null): string | null =>
	text === null || text.trim() === '' ? null : text;

export function descriptionView(
	product: Pick<Product, 'description' | 'enrichment'>,
): DescriptionView {
	const own = filled(product.description);
	if (own !== null) return { source: 'own', text: own };

	const { enrichment } = product;
	const generated =
		enrichment.status === 'READY'
			? filled(enrichment.generatedDescription)
			: null;

	return generated === null
		? { source: 'none' }
		: { source: 'generated', text: generated };
}
