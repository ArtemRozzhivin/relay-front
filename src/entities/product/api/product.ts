import { api, LIST_TAG_ID } from '@/shared/api';
import { API_MAX_PAGE_LIMIT, API_ROUTES, HTTP_METHODS } from '@/shared/config';
import { compactParams } from '@/shared/lib';

import type {
	GetProductsParams,
	GetProductsResponse,
	ProductPage,
} from '../model/get-products';

export type GetProductsArgs = Omit<GetProductsParams, 'cursor'>;

export const productApi = api.injectEndpoints({
	endpoints: (build) => ({
		getProducts: build.infiniteQuery<
			ProductPage,
			GetProductsArgs,
			string | null
		>({
			infiniteQueryOptions: {
				initialPageParam: null,
				getNextPageParam: (lastPage) => lastPage.nextCursor,
			},
			query: ({
				queryArg: { q, priceMin, priceMax, enrichment, category, limit },
				pageParam,
			}) => ({
				url: API_ROUTES.PRODUCTS.LIST,
				method: HTTP_METHODS.GET,
				// compactParams drops the first page's null cursor, which fetchBaseQuery would send as `cursor=null`.
				params: compactParams({
					limit:
						limit === undefined
							? undefined
							: Math.min(limit, API_MAX_PAGE_LIMIT),
					q,
					priceMin,
					priceMax,
					enrichment,
					category,
					cursor: pageParam,
				}),
			}),
			// Each page's links are signed by its own request, so a Load more page is younger than page 1.
			transformResponse: (response: GetProductsResponse): ProductPage => ({
				...response.data,
				receivedAt: Date.now(),
			}),
			providesTags: [{ type: 'Product', id: LIST_TAG_ID }],
		}),
		// plop:endpoint
	}),
});

export const { useGetProductsInfiniteQuery } = productApi;
// plop:hook
