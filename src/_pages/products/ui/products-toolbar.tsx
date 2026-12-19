'use client';

import { type JSX, type ReactNode, useId, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

import { useFocusRescue } from '@/shared/lib/hooks';
import { Badge, Button, Text } from '@/shared/ui';

import {
	filtersSet,
	PRODUCTS_COPY,
	productsTotal,
	searchMatches,
} from '../config';

type FiltersFold = {
	controlsId: string;
	collapsed: boolean;
};

type ProductsToolbarProps = {
	search: ReactNode;
	filters: (fold: FiltersFold) => ReactNode;
	activeFilters: number;
	total: number | null;
	isFiltered: boolean;
};

export function ProductsToolbar({
	search,
	filters,
	activeFilters,
	total,
	isFiltered,
}: ProductsToolbarProps): JSX.Element {
	// An account that turns out to have no products loses the toolbar: the import offer is next to its spot.
	const rescueFocus = useFocusRescue<HTMLDivElement>('region');
	const controlsId = useId();
	const [isOpen, setIsOpen] = useState(false);

	const count = (): string | null => {
		if (total === null) return null;
		return isFiltered ? searchMatches(total) : productsTotal(total);
	};

	return (
		<div
			ref={rescueFocus}
			className="flex flex-wrap items-start gap-x-3 gap-y-2"
		>
			<div className="min-w-0 basis-full lg:max-w-xs lg:min-w-48 lg:flex-1 lg:basis-auto">
				{search}
			</div>
			<Button
				type="button"
				variant="outline"
				aria-expanded={isOpen}
				aria-controls={controlsId}
				aria-label={activeFilters > 0 ? filtersSet(activeFilters) : undefined}
				onClick={() => setIsOpen((open) => !open)}
				className="order-2 ms-auto lg:hidden"
			>
				<SlidersHorizontal aria-hidden="true" />
				{PRODUCTS_COPY.filters}
				{activeFilters > 0 ? (
					<Badge className="tabular-nums">{activeFilters}</Badge>
				) : null}
			</Button>
			{filters({ controlsId, collapsed: !isOpen })}
			{/* Last on a wide screen's one line; a narrow one moves it up beside Filters. Its fixed
			    height keeps the list still while a search loads. */}
			<Text
				role="status"
				variant="secondary"
				className="order-1 flex h-9 items-center whitespace-nowrap lg:order-none lg:ms-auto"
			>
				{count()}
			</Text>
		</div>
	);
}
