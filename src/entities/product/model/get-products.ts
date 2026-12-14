import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { Product } from './product';

export type GetProductsParams = {
	limit?: number;
	cursor?: string;
};

export type GetProductsResponse = ApiSuccessResponse<Page<Product>>;

export type ProductPage = Page<Product> & { receivedAt: number };
