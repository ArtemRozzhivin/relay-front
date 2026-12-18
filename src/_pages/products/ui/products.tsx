'use client';

import { type JSX, useRef } from 'react';
import Link from 'next/link';
import { Upload } from 'lucide-react';

import { useCurrentPipeline } from '@/features/find-current-pipeline';

import {
	hasFailedImageOrCategory,
	hasPendingImageOrCategory,
	useProducts,
} from '@/entities/product';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { cn } from '@/shared/lib';
import {
	Button,
	ErrorState,
	LoadingAnnouncer,
	LoadMoreButton,
	PageShell,
	Panel,
	PanelFooter,
	PanelToolbar,
	TableSkeleton,
} from '@/shared/ui';

import {
	PRODUCTS_COPY,
	PRODUCTS_PAGE_SIZE,
	PRODUCTS_TABLE_COLUMNS,
} from '../config';
import { areProductsProcessing } from '../lib';
import {
	useOpenProduct,
	useProductsSearch,
	useRefetchOnExpiry,
} from '../model';
import { ProductDetailsModal } from './product-details-modal';
import { NoMatchingProducts, NoProductsYet } from './products-empty-state';
import { ProductsSearch } from './products-search';
import { ProductsTable } from './products-table';
import { StatusExplainer } from './status-explainer';

export function ProductsPage(): JSX.Element {
	const { input, filters, hasSearch, change, submit, clear } =
		useProductsSearch();
	const {
		products,
		total,
		hasMore,
		loadMore,
		isLoading,
		isReplacing,
		isLoadingMore,
		isRefreshing,
		error,
		refetch,
	} = useProducts({ limit: PRODUCTS_PAGE_SIZE, ...filters });
	const onExpired = useRefetchOnExpiry(refetch);
	const processing = areProductsProcessing(useCurrentPipeline());
	const { opened, open, close } = useOpenProduct(products);
	const searchInput = useRef<HTMLInputElement>(null);
	// An empty catalogue offers an import, not a search; a search typed or applied keeps its field.
	const isCatalogueEmpty = !hasSearch && input === '' && total === 0;

	const clearSearch = (): void => {
		clear();
		searchInput.current?.focus();
	};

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
			if (error) {
				return (
					<ErrorState
						message={error.message}
						requestId={error.requestId}
						retryAfterSeconds={rateLimitWait(error)}
						onRetry={refetch}
					/>
				);
			}
			return filters.q === undefined ? (
				<NoProductsYet />
			) : (
				<NoMatchingProducts search={filters.q} onClearSearch={clearSearch} />
			);
		}

		return (
			<>
				{/* Outside the busy list: a live region inside one may not be read until it is done. */}
				{isReplacing ? (
					<LoadingAnnouncer label={PRODUCTS_COPY.loading} />
				) : null}
				<div
					aria-busy={isReplacing}
					className={cn(
						'flex flex-col motion-safe:transition-opacity',
						isReplacing && 'opacity-60',
					)}
				>
					<ProductsTable
						products={products}
						processing={processing}
						onOpen={open}
						onExpired={onExpired}
					/>
					{error ? (
						<ErrorState
							message={error.message}
							requestId={error.requestId}
							retryAfterSeconds={rateLimitWait(error)}
							onRetry={refetch}
						/>
					) : null}
					<PanelFooter>
						<LoadMoreButton
							hasMore={hasMore}
							isLoadingMore={isLoadingMore}
							isRefreshing={isRefreshing}
							onLoadMore={loadMore}
							loadedCount={products.length}
							retryAfterSeconds={rateLimitWait(error)}
							requestId={error?.requestId}
							size="sm"
						/>
					</PanelFooter>
				</div>
			</>
		);
	};

	return (
		<PageShell
			title={PRODUCTS_COPY.title}
			description={PRODUCTS_COPY.description}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						<Upload aria-hidden="true" />
						{PRODUCTS_COPY.newImport}
					</Link>
				</Button>
			}
		>
			<Panel>
				{isCatalogueEmpty ? null : (
					<PanelToolbar>
						<ProductsSearch
							input={input}
							hasSearch={hasSearch}
							total={total}
							inputRef={searchInput}
							onChange={change}
							onSubmit={submit}
						/>
					</PanelToolbar>
				)}
				{renderList()}
			</Panel>
			{/* Live data shows and hides it: above the list, it would move the rows under the pointer. */}
			<StatusExplainer
				failed={products.some(hasFailedImageOrCategory)}
				pending={products.some(hasPendingImageOrCategory)}
			/>
			{opened === null ? null : (
				<ProductDetailsModal
					product={opened}
					processing={processing}
					onExpired={onExpired}
					onClose={close}
				/>
			)}
		</PageShell>
	);
}
