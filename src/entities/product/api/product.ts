import {
	api,
	attachmentFileName,
	LIST_TAG_ID,
	readFileOrEnvelope,
} from '@/shared/api';
import {
	API_MAX_PAGE_LIMIT,
	API_ROUTES,
	HTTP_HEADERS,
	HTTP_METHODS,
} from '@/shared/config';
import { compactParams } from '@/shared/lib';

import { productsExportFileName } from '../lib/products-export-file-name';
import type {
	ExportProductsArgs,
	ProductsExport,
} from '../model/export-products';
import type {
	GetProductsFilters,
	GetProductsParams,
	GetProductsResponse,
	ProductPage,
} from '../model/get-products';

export type GetProductsArgs = Omit<GetProductsParams, 'cursor'>;

// One pick for the list and the export, so a file holds what the list showed when it was asked for.
const productFilters = ({
	q,
	priceMin,
	priceMax,
	enrichment,
	category,
}: GetProductsFilters): GetProductsFilters => ({
	q,
	priceMin,
	priceMax,
	enrichment,
	category,
});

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
			query: ({ queryArg, pageParam }) => ({
				url: API_ROUTES.PRODUCTS.LIST,
				method: HTTP_METHODS.GET,
				// compactParams drops the first page's null cursor, which fetchBaseQuery would send as `cursor=null`.
				params: compactParams({
					limit:
						queryArg.limit === undefined
							? undefined
							: Math.min(queryArg.limit, API_MAX_PAGE_LIMIT),
					...productFilters(queryArg),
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
		// A mutation, though a GET: every press downloads afresh, and nothing caches, refetches or invalidates it.
		exportProducts: build.mutation<ProductsExport, ExportProductsArgs>({
			query: (filters) => ({
				url: API_ROUTES.PRODUCTS.EXPORT,
				method: HTTP_METHODS.GET,
				params: compactParams(productFilters(filters)),
				responseHandler: readFileOrEnvelope,
			}),
			// An object URL, not the Blob: the store and its actions take serializable values only.
			transformResponse: (file: Blob, meta): ProductsExport => ({
				objectUrl: URL.createObjectURL(file),
				fileName:
					attachmentFileName(
						meta?.response?.headers.get(HTTP_HEADERS.CONTENT_DISPOSITION),
					) ?? productsExportFileName(new Date()),
			}),
		}),
		// plop:endpoint
	}),
});

export const { useGetProductsInfiniteQuery } = productApi;
export const { useExportProductsMutation } = productApi;
// plop:hook
