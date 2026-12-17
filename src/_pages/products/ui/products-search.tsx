'use client';

import { type JSX, type Ref, useId } from 'react';

import { PRODUCT_SEARCH_MAX_LENGTH } from '@/entities/product';

import { Input, Label, Text } from '@/shared/ui';

import { PRODUCTS_COPY, productsTotal, searchMatches } from '../config';

type ProductsSearchProps = {
	input: string;
	search: string | null;
	total: number | null;
	inputRef: Ref<HTMLInputElement>;
	onChange: (text: string) => void;
	onSubmit: () => void;
};

export function ProductsSearch({
	input,
	search,
	total,
	inputRef,
	onChange,
	onSubmit,
}: ProductsSearchProps): JSX.Element {
	const inputId = useId();

	const count = (): string | null => {
		if (total === null) return null;
		return search === null ? productsTotal(total) : searchMatches(total);
	};

	return (
		<form
			role="search"
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				onSubmit();
			}}
			className="flex flex-col gap-2"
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
			<Text role="status" size="sm" variant="secondary">
				{count()}
			</Text>
		</form>
	);
}
