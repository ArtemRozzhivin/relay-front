'use client';

import { type JSX, useDeferredValue, useMemo, useState } from 'react';

import { useCurrentPipeline } from '@/features/find-current-pipeline';

import {
	type GetProductsArgs,
	type Product,
	useProducts,
} from '@/entities/product';

import { rateLimitWait } from '@/shared/api';
import {
	Container,
	ErrorState,
	H1,
	LoadMoreButton,
	TableSkeleton,
} from '@/shared/ui';

import {
	PRODUCTS_COPY,
	PRODUCTS_PAGE_SIZE,
	PRODUCTS_TABLE_COLUMNS,
} from '../config';
import { areProductsProcessing, filterProducts } from '../lib';
import { useOpenProduct, useRefetchOnExpiry } from '../model';
import { ProductDetailsModal } from './product-details-modal';
import { NoMatchingProducts, NoProductsYet } from './products-empty-state';
import { ProductsFilter } from './products-filter';
import { ProductsTable } from './products-table';
import { StatusExplainer } from './status-explainer';

const PRODUCTS_QUERY: GetProductsArgs = { limit: PRODUCTS_PAGE_SIZE };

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
		isRefreshing,
		error,
		refetch,
	} = useProducts(PRODUCTS_QUERY);
	const onExpired = useRefetchOnExpiry(refetch);
	const processing = areProductsProcessing(useCurrentPipeline());
	const [query, setQuery] = useState('');
	const appliedQuery = useDeferredValue(query);

	const shown = useMemo(
		() => filterProducts(products, appliedQuery),
		[products, appliedQuery],
	);
	const isFiltering = appliedQuery.trim() !== '';
	const { opened, open, close } = useOpenProduct(products);

	const renderList = (): JSX.Element => {
		if (isLoading) {
			return (
				<TableSkeleton
					columns={PRODUCTS_TABLE_COLUMNS}
					loadingLabel={PRODUCTS_COPY.loading}
				/>
			);
		}

		if (products.length === 0) {
			return error ? (
				<ErrorState
					message={error.message}
					requestId={error.requestId}
					retryAfterSeconds={rateLimitWait(error)}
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
					matches={isFiltering ? shown.length : null}
					onQueryChange={setQuery}
				/>
				{shown.length === 0 ? (
					<NoMatchingProducts
						query={appliedQuery}
						onClearFilter={() => setQuery('')}
					/>
				) : (
					<ProductsTable
						products={shown}
						processing={processing}
						onOpen={open}
						onExpired={onExpired}
					/>
				)}
				{error ? (
					<ErrorState
						message={error.message}
						requestId={error.requestId}
						retryAfterSeconds={rateLimitWait(error)}
						onRetry={refetch}
					/>
				) : null}
				<LoadMoreButton
					hasMore={hasMore}
					isLoadingMore={isLoadingMore}
					isRefreshing={isRefreshing}
					onLoadMore={loadMore}
					loadedCount={products.length}
					retryAfterSeconds={rateLimitWait(error)}
					requestId={error?.requestId}
					className="self-center"
				/>
			</div>
		);
	};

	return (
		<main className="py-16">
			<Container className="flex flex-col gap-6">
				<H1>{PRODUCTS_COPY.title}</H1>
				{renderList()}
				{/* Live data shows and hides it: above the list, it would move the rows under the pointer. */}
				<StatusExplainer
					failed={products.some(isFailed)}
					pending={products.some(isPending)}
				/>
			</Container>
			{opened === null ? null : (
				<ProductDetailsModal
					product={opened}
					processing={processing}
					onExpired={onExpired}
					onClose={close}
				/>
			)}
		</main>
	);
}
