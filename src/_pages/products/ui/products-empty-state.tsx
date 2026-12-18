'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { SearchX } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button, ClearFiltersButton, EmptyState } from '@/shared/ui';

import {
	noMatchingFilteredProducts,
	noMatchingProducts,
	PRODUCTS_COPY,
} from '../config';

export function NoProductsYet(): JSX.Element {
	return (
		<EmptyState
			title={PRODUCTS_COPY.noProducts}
			description={PRODUCTS_COPY.noProductsDescription}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						{PRODUCTS_COPY.importFirstCsv}
					</Link>
				</Button>
			}
		/>
	);
}

type NoMatchingProductsProps = {
	search: string | undefined;
	hasFilters: boolean;
	onClear: () => void;
};

function noMatchCopy(
	search: string | undefined,
	hasFilters: boolean,
): { title: string; description: string; clear: string } {
	if (search === undefined) {
		return {
			title: PRODUCTS_COPY.noMatchingFilters,
			description: PRODUCTS_COPY.noMatchingFiltersDescription,
			clear: PRODUCTS_COPY.clearFilters,
		};
	}
	if (!hasFilters) {
		return {
			title: noMatchingProducts(search),
			description: PRODUCTS_COPY.noMatchingProductsDescription,
			clear: PRODUCTS_COPY.clearSearch,
		};
	}
	return {
		title: noMatchingFilteredProducts(search),
		description: PRODUCTS_COPY.noMatchingFilteredDescription,
		clear: PRODUCTS_COPY.clearSearchAndFilters,
	};
}

export function NoMatchingProducts({
	search,
	hasFilters,
	onClear,
}: NoMatchingProductsProps): JSX.Element {
	const { title, description, clear } = noMatchCopy(search, hasFilters);

	return (
		<EmptyState
			icon={SearchX}
			title={title}
			description={description}
			action={<ClearFiltersButton label={clear} onClick={onClear} />}
		/>
	);
}
