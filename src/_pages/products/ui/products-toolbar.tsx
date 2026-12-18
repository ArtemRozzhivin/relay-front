'use client';

import type { JSX, ReactNode } from 'react';

import { useFocusRescue } from '@/shared/lib/hooks';
import { Text } from '@/shared/ui';

import { productsTotal, searchMatches } from '../config';

type ProductsToolbarProps = {
	search: ReactNode;
	filters: ReactNode;
	total: number | null;
	isFiltered: boolean;
};

export function ProductsToolbar({
	search,
	filters,
	total,
	isFiltered,
}: ProductsToolbarProps): JSX.Element {
	// An account that turns out to have no products loses the toolbar: the import offer is next to its spot.
	const rescueFocus = useFocusRescue<HTMLDivElement>('region');

	const count = (): string | null => {
		if (total === null) return null;
		return isFiltered ? searchMatches(total) : productsTotal(total);
	};

	return (
		<div ref={rescueFocus} className="flex flex-col gap-2">
			<div className="flex flex-wrap items-start gap-x-6 gap-y-4">
				{search}
				{filters}
			</div>
			{/* Its line stays while a list loads, so the list under it doesn't move. */}
			<Text role="status" size="sm" variant="secondary" className="min-h-5">
				{count()}
			</Text>
		</div>
	);
}
