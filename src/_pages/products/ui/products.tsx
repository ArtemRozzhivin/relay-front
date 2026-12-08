'use client';

import { type JSX, useMemo, useState } from 'react';

import { useCurrentPipeline } from '@/features/find-current-pipeline';

import {
	type GetProductsArgs,
	type Product,
	useGetProductsInfiniteQuery,
	useProducts,
} from '@/entities/product';

import { Container, ErrorState, H1, LoadMoreButton } from '@/shared/ui';

import { PRODUCTS_COPY, PRODUCTS_PAGE_SIZE } from '../config';
import { areProductsProcessing, filterProducts } from '../lib';
import { useRefetchOnExpiry } from '../model';
import { ProductDetailsModal } from './product-details-modal';
import { NoMatchingProducts, NoProductsYet } from './products-empty-state';
import { ProductsFilter } from './products-filter';
import { ProductsTable } from './products-table';
import { ProductsTableSkeleton } from './products-table-skeleton';
import { StatusExplainer } from './status-explainer';

const PRODUCTS_QUERY: GetProductsArgs = { limit: PRODUCTS_PAGE_SIZE };

const NO_STATE = {};
// useProducts' refetch returns nothing; this subscription's resolves once the refetch settles.
const SETTLE_ONLY = { selectFromResult: () => NO_STATE };

const isFailed = ({ image, enrichment }: Product): boolean =>
	image?.status === 'FAILED' || enrichment.status === 'FAILED';

const isPending = ({ image, enrichment }: Product): boolean =>
	image?.status === 'PENDING' || enrichment.status === 'PENDING';

export function ProductsPage(): JSX.Element {
	const {
		products,
		hasMore,
		loadMore,
		isLoading,
		isLoadingMore,
		error,
		refetch,
	} = useProducts(PRODUCTS_QUERY);
	const { refetch: refetchAndSettle } = useGetProductsInfiniteQuery(
		PRODUCTS_QUERY,
		SETTLE_ONLY,
	);
	const onExpired = useRefetchOnExpiry(refetchAndSettle);
	const processing = areProductsProcessing(useCurrentPipeline());
	const [query, setQuery] = useState('');
	const [openId, setOpenId] = useState<string | null>(null);

	const shown = useMemo(
		() => filterProducts(products, query),
		[products, query],
	);
	const opened = products.find((product) => product.id === openId) ?? null;

	const renderList = (): JSX.Element => {
		if (isLoading) return <ProductsTableSkeleton />;

		if (products.length === 0) {
			return error ? (
				<ErrorState
					message={error.message}
					requestId={error.requestId}
					onRetry={refetch}
				/>
			) : (
				<NoProductsYet />
			);
		}

		return (
			<div className="flex flex-col gap-4">
				<ProductsFilter
					query={query}
					loaded={products.length}
					shown={shown.length}
					onQueryChange={setQuery}
				/>
				{shown.length === 0 ? (
					<NoMatchingProducts
						query={query}
						onClearFilter={() => setQuery('')}
					/>
				) : (
					<ProductsTable
						products={shown}
						processing={processing}
						onOpen={setOpenId}
						onExpired={onExpired}
					/>
				)}
				{error ? (
					<ErrorState
						message={error.message}
						requestId={error.requestId}
						onRetry={refetch}
					/>
				) : null}
				<LoadMoreButton
					hasNextPage={hasMore}
					isFetchingNextPage={isLoadingMore}
					onLoadMore={loadMore}
					className="self-center"
				/>
			</div>
		);
	};

	return (
		<main className="py-16">
			<Container className="flex flex-col gap-6">
				<H1>{PRODUCTS_COPY.title}</H1>
				<StatusExplainer
					failed={products.some(isFailed)}
					pending={products.some(isPending)}
				/>
				{renderList()}
			</Container>
			{opened === null ? null : (
				<ProductDetailsModal
					product={opened}
					processing={processing}
					onExpired={onExpired}
					onClose={() => setOpenId(null)}
				/>
			)}
		</main>
	);
}
