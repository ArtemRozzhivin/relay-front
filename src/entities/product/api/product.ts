import { api, LIST_TAG_ID } from '@/shared/api';
import { API_ROUTES, HTTP_METHODS } from '@/shared/config';
import { compactParams } from '@/shared/lib';
import type { Page } from '@/shared/types';

import type {
	GetProductsParams,
	GetProductsResponse,
} from '../model/get-products';
import type { Product } from '../model/product';

export type GetProductsArgs = Omit<GetProductsParams, 'cursor'>;

// The API refuses a larger page with a 400.
const MAX_PRODUCTS_LIMIT = 100;

export const productApi = api.injectEndpoints({
	endpoints: (build) => ({
		getProducts: build.infiniteQuery<
			Page<Product>,
			GetProductsArgs,
			string | null
		>({
			infiniteQueryOptions: {
				initialPageParam: null,
				getNextPageParam: (lastPage) => lastPage.nextCursor,
			},
			query: ({ queryArg: { limit }, pageParam }) => ({
				url: API_ROUTES.PRODUCTS.LIST,
				method: HTTP_METHODS.GET,
				// compactParams drops the first page's null cursor, which fetchBaseQuery would send as `cursor=null`.
				params: compactParams({
					limit:
						limit === undefined
							? undefined
							: Math.min(limit, MAX_PRODUCTS_LIMIT),
					cursor: pageParam,
				}),
			}),
			transformResponse: (response: GetProductsResponse) => response.data,
			providesTags: [{ type: 'Product', id: LIST_TAG_ID }],
		}),
		// plop:endpoint
	}),
});

export const { useGetProductsInfiniteQuery } = productApi;
// plop:hook
