import type { ApiSuccessResponse, PageWithTotal } from '@/shared/types';

import type { Category } from './category';
import type { Product, ProductEnrichmentStatus } from './product';

export type GetProductsFilters = {
	q?: string;
	priceMin?: number;
	priceMax?: number;
	enrichment?: readonly ProductEnrichmentStatus[];
	category?: readonly Category[];
};

export type GetProductsParams = GetProductsFilters & {
	limit?: number;
	cursor?: string;
};

export type GetProductsResponse = ApiSuccessResponse<PageWithTotal<Product>>;

export type ProductPage = PageWithTotal<Product> & { receivedAt: number };
