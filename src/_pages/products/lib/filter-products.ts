import { categoryLabel, type Product } from '@/entities/product';

function searchableText(product: Product): string[] {
	const { enrichment } = product;
	const enriched =
		enrichment.status === 'READY'
			? [categoryLabel(enrichment.category), ...enrichment.tags]
			: [];
	return [product.sku, product.name, ...enriched];
}

export function filterProducts(
	products: readonly Product[],
	query: string,
): readonly Product[] {
	const needle = query.trim().toLocaleLowerCase();
	if (needle === '') return products;

	return products.filter((product) =>
		searchableText(product).some((text) =>
			text.toLocaleLowerCase().includes(needle),
		),
	);
}
