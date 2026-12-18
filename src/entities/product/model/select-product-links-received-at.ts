import { productApi } from '../api/product';
import type { Product } from './product';

type ProductCacheState = Parameters<
	typeof productApi.util.selectCachedArgsForQuery
>[0];

const carriesLink = ({ image }: Product, link: string): boolean =>
	image?.status === 'READY' &&
	(image.thumb === link || image.medium === link || image.large === link);

// By link, not only by id: a search and the full list can both hold the product, signed at other times.
export function selectProductLinksReceivedAt(
	state: ProductCacheState,
	productId: string,
	link: string,
): number | null {
	for (const args of productApi.util.selectCachedArgsForQuery(
		state,
		'getProducts',
	)) {
		const pages =
			productApi.endpoints.getProducts.select(args)(state).data?.pages ?? [];
		const page = pages.find(({ items }) =>
			items.some((item) => item.id === productId && carriesLink(item, link)),
		);
		if (page !== undefined) return page.receivedAt;
	}
	return null;
}
