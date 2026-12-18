'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { SearchX } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button, ClearFiltersButton, EmptyState } from '@/shared/ui';

import { noMatchingProducts, PRODUCTS_COPY } from '../config';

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
	search: string;
	onClearSearch: () => void;
};

export function NoMatchingProducts({
	search,
	onClearSearch,
}: NoMatchingProductsProps): JSX.Element {
	return (
		<EmptyState
			icon={SearchX}
			title={noMatchingProducts(search)}
			description={PRODUCTS_COPY.noMatchingProductsDescription}
			action={
				<ClearFiltersButton
					label={PRODUCTS_COPY.clearSearch}
					onClick={onClearSearch}
				/>
			}
		/>
	);
}
