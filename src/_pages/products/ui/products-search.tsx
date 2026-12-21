'use client';

import { type JSX, type Ref, useId } from 'react';
import { Search } from 'lucide-react';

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
			className={cn('relative', className)}
		>
			<Label htmlFor={inputId} className="sr-only">
				{PRODUCTS_COPY.searchLabel}
			</Label>
			<Search
				aria-hidden="true"
				className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
			/>
			<Input
				ref={inputRef}
				id={inputId}
				type="search"
				value={input}
				placeholder={PRODUCTS_COPY.searchLabel}
				maxLength={PRODUCT_SEARCH_MAX_LENGTH}
				autoComplete="off"
				onChange={(event) => onChange(event.target.value)}
				className="pl-8"
			/>
		</form>
	);
}
