'use client';

import { type JSX, type Ref, useId } from 'react';

import { PRODUCT_SEARCH_MAX_LENGTH } from '@/entities/product';

import { cn } from '@/shared/lib';
import { Input, Label } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';

type ProductsSearchProps = {
	input: string;
	inputRef: Ref<HTMLInputElement>;
	onChange: (text: string) => void;
	onSubmit: () => void;
	className?: string;
};

export function ProductsSearch({
	input,
	inputRef,
	onChange,
	onSubmit,
	className,
}: ProductsSearchProps): JSX.Element {
	const inputId = useId();

	return (
		<form
			role="search"
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				onSubmit();
			}}
			className={cn('flex flex-col gap-2', className)}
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
			/>
		</form>
	);
}
