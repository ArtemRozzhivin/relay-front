'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { SearchX } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, EmptyState } from '@/shared/ui';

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
	query: string;
	onClearFilter: () => void;
};

export function NoMatchingProducts({
	query,
	onClearFilter,
}: NoMatchingProductsProps): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<EmptyState
			icon={SearchX}
			title={noMatchingProducts(query.trim())}
			description={PRODUCTS_COPY.noMatchingProductsDescription}
			action={
				<Button
					ref={rescueFocus}
					type="button"
					variant="outline"
					onClick={onClearFilter}
				>
					{PRODUCTS_COPY.clearFilter}
				</Button>
			}
		/>
	);
}
