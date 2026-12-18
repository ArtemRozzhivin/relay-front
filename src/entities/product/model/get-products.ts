import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { Product } from './product';

export type GetProductsFilters = {
	q?: string;
};

export type GetProductsParams = GetProductsFilters & {
	limit?: number;
	cursor?: string;
};

export type ProductsAnswer = Page<Product> & { total: number };

export type GetProductsResponse = ApiSuccessResponse<ProductsAnswer>;

export type ProductPage = ProductsAnswer & { receivedAt: number };
