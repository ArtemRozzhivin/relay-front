import { productApi } from '../api/product';

type ProductCacheState = Parameters<
	typeof productApi.util.selectCachedArgsForQuery
>[0];

export function selectProductLinksReceivedAt(
	state: ProductCacheState,
	productId: string,
): number | null {
	for (const args of productApi.util.selectCachedArgsForQuery(
		state,
		'getProducts',
	)) {
		const pages =
			productApi.endpoints.getProducts.select(args)(state).data?.pages ?? [];
		const page = pages.find(({ items }) =>
			items.some(({ id }) => id === productId),
		);
		if (page !== undefined) return page.receivedAt;
	}
	return null;
}
