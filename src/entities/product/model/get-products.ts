import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { Product } from './product';

/**
 * `GET /products` takes these two and nothing else: no search, filter, sort or
 * total (`docs/relay/api.md` §6; `relay-api/src/products/products.schema.ts:8-18`).
 * Send only defined values: an empty one is a `400`.
 */
export type GetProductsParams = {
	/** 1–100, default 20. */
	limit?: number;
	/** The previous page's `nextCursor`. */
	cursor?: string;
};

/** The account's products, by sku A→Z, one page. */
export type GetProductsResponse = ApiSuccessResponse<Page<Product>>;
