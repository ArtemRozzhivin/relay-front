'use client';

import { useDeferredValue } from 'react';
import { createParser, parseAsStringLiteral, useQueryStates } from 'nuqs';

import {
	type Category,
	type GetProductsFilters,
	PRODUCT_CATEGORIES,
	PRODUCT_ENRICHMENT_STATUSES,
	PRODUCT_PRICE_MAX_CENTS,
	type ProductEnrichmentStatus,
} from '@/entities/product';

import { isInvertedPriceRange, type PriceRange } from '../lib';

const parseAsCents = createParser({
	parse: (value: string) =>
		/^\d+$/.test(value) && Number(value) <= PRODUCT_PRICE_MAX_CENTS
			? Number(value)
			: null,
	serialize: (cents: number) => String(cents),
});

const PARSERS = {
	enrichment: parseAsStringLiteral(PRODUCT_ENRICHMENT_STATUSES),
	category: parseAsStringLiteral(PRODUCT_CATEGORIES),
	priceMin: parseAsCents,
	priceMax: parseAsCents,
};

// Only an enriched product has a category: beside another state, a category would match nothing.
const takesCategory = (enrichment: ProductEnrichmentStatus | null): boolean =>
	enrichment === null || enrichment === 'READY';

const listOf = <T>(value: T | null): T[] | undefined =>
	value === null ? undefined : [value];

interface UseProductsFiltersReturn {
	enrichment: ProductEnrichmentStatus | undefined;
	category: Category | undefined;
	price: PriceRange;
	filters: GetProductsFilters;
	hasFilters: boolean;
	setEnrichment: (enrichment: ProductEnrichmentStatus | null) => void;
	setCategory: (category: Category | null) => void;
	setPrice: (price: PriceRange) => void;
	clearFilters: () => void;
}

export function useProductsFilters(): UseProductsFiltersReturn {
	const [state, setFilters] = useQueryStates(PARSERS);
	const { enrichment } = state;
	const category = takesCategory(enrichment) ? state.category : null;
	const price: PriceRange = {
		min: state.priceMin ?? undefined,
		max: state.priceMax ?? undefined,
	};
	// The API refuses a minimum above the maximum, so a range like that from the address isn't sent.
	const sentPrice = isInvertedPriceRange(price) ? {} : price;

	// The list follows in a deferred render, as the search does, so a click never waits on a long list.
	const listEnrichment = useDeferredValue(enrichment);
	const listCategory = useDeferredValue(category);
	const listPriceMin = useDeferredValue(sentPrice.min);
	const listPriceMax = useDeferredValue(sentPrice.max);

	return {
		enrichment: enrichment ?? undefined,
		category: category ?? undefined,
		price,
		filters: {
			priceMin: listPriceMin,
			priceMax: listPriceMax,
			enrichment: listOf(listEnrichment),
			category: listOf(listCategory),
		},
		hasFilters:
			listEnrichment !== null ||
			listCategory !== null ||
			listPriceMin !== undefined ||
			listPriceMax !== undefined,
		setEnrichment: (next) => {
			// Writes the category shown, so one the address held but the state ruled out goes too.
			void setFilters({
				enrichment: next,
				category: takesCategory(next) ? category : null,
			});
		},
		setCategory: (next) => {
			void setFilters({
				category: next,
				enrichment:
					next !== null && !takesCategory(enrichment) ? 'READY' : enrichment,
			});
		},
		setPrice: (next) => {
			void setFilters({
				priceMin: next.min ?? null,
				priceMax: next.max ?? null,
			});
		},
		clearFilters: () => {
			void setFilters(null);
		},
	};
}
