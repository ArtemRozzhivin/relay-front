import { productApi } from '../api/product';

type ProductCacheState = Parameters<
	typeof productApi.util.selectCachedArgsForQuery
>[0];

export function selectLoadedProductPages(state: ProductCacheState): number {
	return productApi.util
		.selectCachedArgsForQuery(state, 'getProducts')
		.reduce(
			(pages, args) =>
				pages +
				(productApi.endpoints.getProducts.select(args)(state).data?.pages
					.length ?? 0),
			0,
		);
}
