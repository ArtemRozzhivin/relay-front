import type { ApiSuccessResponse, PageWithTotal } from '@/shared/types';

import type { Product } from './product';

export type GetProductsParams = {
	limit?: number;
	cursor?: string;
};

export type GetProductsResponse = ApiSuccessResponse<PageWithTotal<Product>>;

export type ProductPage = PageWithTotal<Product> & { receivedAt: number };
