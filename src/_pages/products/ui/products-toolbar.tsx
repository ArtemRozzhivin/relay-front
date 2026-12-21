'use client';

import { type JSX, type ReactNode, useId, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

import { cn } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';
import { Badge, Button, Text } from '@/shared/ui';

import { PRODUCTS_COPY, productsTotal, searchMatches } from '../config';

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
	isReplacing: boolean;
};

export function ProductsToolbar({
	search,
	filters,
	activeFilters,
	total,
	isFiltered,
	isReplacing,
}: ProductsToolbarProps): JSX.Element {
	// An account that turns out to have no products loses the toolbar: the import offer is next to its spot.
	const rescueFocus = useFocusRescue<HTMLDivElement>('region');
	const controlsId = useId();
	const [isOpen, setIsOpen] = useState(false);

	const count =
		total === null
			? null
			: isFiltered
				? searchMatches(total)
				: productsTotal(total);
	const [lastCount, setLastCount] = useState(count);
	if (!isReplacing && count !== lastCount) setLastCount(count);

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
				onClick={() => setIsOpen((open) => !open)}
				className="order-2 ms-auto lg:hidden"
			>
				<SlidersHorizontal aria-hidden="true" />
				{PRODUCTS_COPY.filters}
				{activeFilters > 0 ? (
					<>
						{' '}
						<Badge className="tabular-nums">{activeFilters}</Badge>
						<span className="sr-only"> {PRODUCTS_COPY.filtersSetSuffix}</span>
					</>
				) : null}
			</Button>
			{filters({ controlsId, collapsed: !isOpen })}
			{/* Last on a wide screen's one line; a narrow one moves it up beside Filters. Its width
			    decides where the line wraps, so a new list keeps the last count, dimmed, until it comes. */}
			<Text
				role="status"
				variant="secondary"
				aria-busy={isReplacing}
				className={cn(
					'order-1 flex h-9 items-center whitespace-nowrap motion-safe:transition-opacity lg:order-none lg:ms-auto',
					isReplacing && 'opacity-60',
				)}
			>
				{isReplacing ? lastCount : count}
			</Text>
		</div>
	);
}
