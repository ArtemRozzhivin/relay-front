'use client';

import { type JSX, useId } from 'react';

import { cn } from '@/shared/lib';
import { Input, Label, Text } from '@/shared/ui';

import { filterLabel, filterMatches, PRODUCTS_COPY } from '../config';

type ProductsFilterProps = {
	query: string;
	loaded: number;
	matches: number | null;
	onQueryChange: (query: string) => void;
	className?: string;
};

export function ProductsFilter({
	query,
	loaded,
	matches,
	onQueryChange,
	className,
}: ProductsFilterProps): JSX.Element {
	const inputId = useId();
	const noteId = useId();

	return (
		<div className={cn('flex flex-col gap-2', className)}>
			<Label htmlFor={inputId}>{filterLabel(loaded)}</Label>
			<Input
				id={inputId}
				type="search"
				value={query}
				placeholder={PRODUCTS_COPY.filterPlaceholder}
				autoComplete="off"
				aria-describedby={noteId}
				onChange={(event) => onQueryChange(event.target.value)}
				className="max-w-sm"
			/>
			<Text id={noteId} size="xs" variant="secondary">
				{PRODUCTS_COPY.filterNote}
			</Text>
			<Text role="status" size="sm" variant="secondary">
				{matches === null ? null : filterMatches(matches, loaded)}
			</Text>
		</div>
	);
}
