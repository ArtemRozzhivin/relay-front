'use client';

import { type JSX, type Ref, useId } from 'react';

import { PRODUCT_SEARCH_MAX_LENGTH } from '@/entities/product';

import { useFocusRescue } from '@/shared/lib/hooks';
import { Input, Label, Text } from '@/shared/ui';

import { PRODUCTS_COPY, productsTotal, searchMatches } from '../config';

type ProductsSearchProps = {
	input: string;
	hasSearch: boolean;
	total: number | null;
	inputRef: Ref<HTMLInputElement>;
	onChange: (text: string) => void;
	onSubmit: () => void;
};

export function ProductsSearch({
	input,
	hasSearch,
	total,
	inputRef,
	onChange,
	onSubmit,
}: ProductsSearchProps): JSX.Element {
	const inputId = useId();
	// An account that turns out to have no products loses the field: the import offer is next to its spot.
	const rescueFocus = useFocusRescue<HTMLFormElement>('region');

	const count = (): string | null => {
		if (total === null) return null;
		return hasSearch ? searchMatches(total) : productsTotal(total);
	};

	return (
		<form
			ref={rescueFocus}
			role="search"
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				onSubmit();
			}}
			className="flex w-full flex-col gap-2"
		>
			<Label htmlFor={inputId}>{PRODUCTS_COPY.searchLabel}</Label>
			<Input
				ref={inputRef}
				id={inputId}
				type="search"
				value={input}
				maxLength={PRODUCT_SEARCH_MAX_LENGTH}
				autoComplete="off"
				onChange={(event) => onChange(event.target.value)}
				className="max-w-sm"
			/>
			{/* Its line stays while a search loads, so the list under it doesn't move. */}
			<Text role="status" size="sm" variant="secondary" className="min-h-5">
				{count()}
			</Text>
		</form>
	);
}
