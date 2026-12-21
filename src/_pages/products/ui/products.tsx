'use client';

import { type JSX, useRef } from 'react';
import Link from 'next/link';
import { Upload } from 'lucide-react';

import { useCurrentPipeline } from '@/features/find-current-pipeline';
import {
	hasProcessOutcome,
	type ImportRun,
	ProcessAnnouncer,
	ProcessOutcome,
	ProductActions,
	useProcessProducts,
} from '@/features/process-products';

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
	StatusAnnouncer,
	TableSkeleton,
} from '@/shared/ui';

import {
	PRODUCTS_COPY,
	PRODUCTS_PAGE_SIZE,
	PRODUCTS_TABLE_COLUMNS,
	selectedAnnouncement,
} from '../config';
import { areProductsProcessing } from '../lib';
import {
	useOpenProduct,
	usePriceRangeDraft,
	useProductSelection,
	useProductsFilters,
	useProductsSearch,
	useRefetchOnExpiry,
} from '../model';
import { ExportProductsButton } from './export-products-button';
import { ProductDetailsModal } from './product-details-modal';
import { NoMatchingProducts, NoProductsYet } from './products-empty-state';
import { ProductsFilterBar } from './products-filter-bar';
import { ProductsSearch } from './products-search';
import { ProductsTable } from './products-table';
import { ProductsToolbar } from './products-toolbar';
import { SelectionBar } from './selection-bar';
import { StatusExplainer } from './status-explainer';

export function ProductsPage(): JSX.Element {
	const search = useProductsSearch();
	const filters = useProductsFilters();
	const price = usePriceRangeDraft(filters.price, filters.setPrice);
	const isFiltered = search.hasSearch || filters.hasFilters;
	const listFilters = { ...search.filters, ...filters.filters };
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
	} = useProducts({ limit: PRODUCTS_PAGE_SIZE, ...listFilters });
	const selection = useProductSelection(products, JSON.stringify(listFilters));
	const selectAll = useRef<HTMLButtonElement>(null);
	const hasSelection = selection.selected.length > 0;
	const process = useProcessProducts({ onSettled: selection.deselect });
	const onExpired = useRefetchOnExpiry(refetch);
	// A cached pipeline the socket missed the end of would hold the actions: read it on each visit.
	const currentPipeline = useCurrentPipeline({
		refetchOnMountOrArgChange: true,
	});
	const processing = areProductsProcessing(currentPipeline);
	const importRun: ImportRun = {
		status: processing
			? 'running'
			: currentPipeline.isLoading || currentPipeline.isRefreshing
				? 'loading'
				: 'none',
		href: currentPipeline.pipeline
			? ROUTING_PATH.PIPELINE_DETAILS(currentPipeline.pipeline.id)
			: null,
		refresh: currentPipeline.refresh,
	};
	const { opened, open, close } = useOpenProduct(products);
	const searchInput = useRef<HTMLInputElement>(null);
	const activeFilters = [
		filters.enrichment !== undefined,
		filters.category !== undefined,
		!price.isBlank,
	].filter(Boolean).length;
	const canClearFilters = activeFilters > 0;
	// An empty catalogue offers an import, not a search; a search or filter set or typed keeps the toolbar.
	const isCatalogueEmpty =
		!isFiltered && search.input === '' && !canClearFilters && total === 0;

	const clearFilters = (): void => {
		filters.clearFilters();
		price.reset();
	};

	const clearSearchAndFilters = (): void => {
		search.clear();
		clearFilters();
		searchInput.current?.focus();
	};

	const renderList = (): JSX.Element => {
		if (isLoading) {
			return (
				<TableSkeleton
					columns={PRODUCTS_TABLE_COLUMNS}
					loadingLabel={PRODUCTS_COPY.loading}
					hasLeadingColumn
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
			return isFiltered ? (
				<NoMatchingProducts
					search={search.filters.q}
					hasFilters={filters.hasFilters}
					onClear={clearSearchAndFilters}
				/>
			) : (
				<NoProductsYet />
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
						selectedSkus={selection.selectedSkus}
						allState={selection.allState}
						selectAllRef={selectAll}
						processing={processing}
						onSelect={selection.select}
						onSelectAll={selection.selectAll}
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
				<>
					<ExportProductsButton filters={listFilters} isEmpty={total === 0} />
					<Button asChild>
						<Link href={ROUTING_PATH.IMPORTS.NEW}>
							<Upload aria-hidden="true" />
							{PRODUCTS_COPY.newImport}
						</Link>
					</Button>
				</>
			}
		>
			{/* Clip, not hidden: hidden makes the panel a scroll container, and the bar would stick to it. */}
			<Panel className="overflow-clip">
				{isCatalogueEmpty ? null : (
					// A wrapping column sizes the toolbar at its narrower max-content width, where the filters
					// drop to a second line, and keeps that height once stretched to the panel.
					<PanelToolbar className="flex-col flex-nowrap items-stretch">
						<ProductsToolbar
							total={total}
							isFiltered={isFiltered}
							isReplacing={isReplacing}
							activeFilters={activeFilters}
							search={
								<ProductsSearch
									input={search.input}
									inputRef={searchInput}
									onChange={search.change}
									onSubmit={search.submit}
								/>
							}
							filters={(fold) => (
								<ProductsFilterBar
									enrichment={filters.enrichment}
									category={filters.category}
									price={price}
									canClear={canClearFilters}
									onEnrichmentChange={filters.setEnrichment}
									onCategoryChange={filters.setCategory}
									onClear={clearFilters}
									className="order-3 basis-full lg:order-none lg:basis-auto"
									{...fold}
								/>
							)}
						/>
					</PanelToolbar>
				)}
				{renderList()}
				{hasSelection || hasProcessOutcome(process) ? (
					<SelectionBar
						count={selection.selected.length}
						actions={
							<ProductActions
								selected={selection.selected}
								process={process}
								importRun={importRun}
								returnFocusTo={selectAll}
							/>
						}
						returnFocusTo={selectAll}
						onClear={selection.clear}
					>
						<ProcessOutcome process={process} />
					</SelectionBar>
				) : null}
				<StatusAnnouncer
					message={
						hasSelection ? selectedAnnouncement(selection.selected.length) : ''
					}
				/>
				<ProcessAnnouncer process={process} />
			</Panel>
			{/* Live data shows and hides it: above the list, it would move the rows under the pointer. */}
			<StatusExplainer
				failed={products.some(hasFailedImageOrCategory)}
				pending={products.some(hasPendingImageOrCategory)}
				className="max-w-prose"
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
