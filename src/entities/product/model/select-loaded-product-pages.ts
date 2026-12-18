import { productApi } from '../api/product';

type ProductCacheState = Parameters<
	typeof productApi.util.selectCachedArgsForQuery
>[0];

// Only lists on screen: on invalidation RTK drops a list nobody subscribes to instead of refetching it.
// RTK copies its subscriptions into the store every 500 ms, so a list just mounted or left counts late.
export function selectLoadedProductPages(state: ProductCacheState): number {
	const { queries, subscriptions } = state[productApi.reducerPath];
	let pages = 0;
	for (const [queryCacheKey, entry] of Object.entries(queries)) {
		if (entry?.endpointName !== 'getProducts') continue;
		const args = entry.originalArgs;
		const isShown = Object.keys(subscriptions[queryCacheKey] ?? {}).length > 0;
		if (args === undefined || !isShown) continue;
		pages +=
			productApi.endpoints.getProducts.select(args)(state).data?.pages.length ??
			0;
	}
	return pages;
}
