'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import {
	FunnelX,
	type LucideIcon,
	PackageOpen,
	SearchX,
	Upload,
} from 'lucide-react';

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
			icon={PackageOpen}
			title={PRODUCTS_COPY.noProducts}
			description={PRODUCTS_COPY.noProductsDescription}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						<Upload aria-hidden="true" />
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
): { title: string; description: string; clear: string; icon: LucideIcon } {
	if (search === undefined) {
		return {
			icon: FunnelX,
			title: PRODUCTS_COPY.noMatchingFilters,
			description: PRODUCTS_COPY.noMatchingFiltersDescription,
			clear: PRODUCTS_COPY.clearFilters,
		};
	}
	if (!hasFilters) {
		return {
			icon: SearchX,
			title: noMatchingProducts(search),
			description: PRODUCTS_COPY.noMatchingProductsDescription,
			clear: PRODUCTS_COPY.clearSearch,
		};
	}
	return {
		icon: SearchX,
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
	const { title, description, clear, icon } = noMatchCopy(search, hasFilters);

	return (
		<EmptyState
			icon={icon}
			title={title}
			description={description}
			action={<ClearFiltersButton label={clear} onClick={onClear} />}
		/>
	);
}
