import { trimmedText, withoutHiddenCharacters } from '@/shared/lib';

import type { Product } from '../model/product';

export type DescriptionView =
	| { source: 'own'; text: string }
	| { source: 'generated'; text: string }
	| { source: 'none' };

export function descriptionView(
	product: Pick<Product, 'description' | 'enrichment'>,
): DescriptionView {
	const own = trimmedText(product.description);
	if (own !== null) return { source: 'own', text: own };

	const { enrichment } = product;
	const generated =
		enrichment.status === 'READY' && enrichment.generatedDescription !== null
			? trimmedText(withoutHiddenCharacters(enrichment.generatedDescription))
			: null;

	return generated === null
		? { source: 'none' }
		: { source: 'generated', text: generated };
}
