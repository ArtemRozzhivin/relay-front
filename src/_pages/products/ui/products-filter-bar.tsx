'use client';

import { type JSX, useId } from 'react';

import {
	type Category,
	CATEGORY_LABELS,
	PRODUCT_CATEGORIES,
	PRODUCT_ENRICHMENT_STATUSES,
	type ProductEnrichmentStatus,
} from '@/entities/product';

import { cn } from '@/shared/lib';
import {
	ClearFiltersButton,
	FilterSelect,
	Input,
	Label,
	Text,
} from '@/shared/ui';

import {
	ENRICHMENT_FILTER_LABELS,
	priceFormat,
	priceNegative,
	priceTooHigh,
	PRODUCTS_COPY,
} from '../config';
import type { PriceInputError } from '../lib';
import type { PriceEdge, UsePriceRangeDraftReturn } from '../model';

const PRICE_LABELS: Record<PriceEdge, string> = {
	min: PRODUCTS_COPY.priceMin,
	max: PRODUCTS_COPY.priceMax,
};

const PRICE_ERRORS: Record<PriceInputError, (label: string) => string> = {
	format: priceFormat,
	negative: priceNegative,
	tooHigh: priceTooHigh,
};

const EDGES: readonly PriceEdge[] = ['min', 'max'];

type ProductsFilterBarProps = {
	enrichment: ProductEnrichmentStatus | undefined;
	category: Category | undefined;
	price: Pick<
		UsePriceRangeDraftReturn,
		'inputs' | 'isInverted' | 'change' | 'commit'
	>;
	canClear: boolean;
	onEnrichmentChange: (enrichment: ProductEnrichmentStatus | null) => void;
	onCategoryChange: (category: Category | null) => void;
	onClear: () => void;
	className?: string;
};

export function ProductsFilterBar({
	enrichment,
	category,
	price,
	canClear,
	onEnrichmentChange,
	onCategoryChange,
	onClear,
	className,
}: ProductsFilterBarProps): JSX.Element {
	const minId = useId();
	const maxId = useId();
	const minErrorId = useId();
	const maxErrorId = useId();
	const rangeErrorId = useId();
	const ids: Record<PriceEdge, { input: string; error: string }> = {
		min: { input: minId, error: minErrorId },
		max: { input: maxId, error: maxErrorId },
	};

	const priceInput = (edge: PriceEdge): JSX.Element => {
		const { value, error } = price.inputs[edge];
		const describedBy = [
			error === null ? null : ids[edge].error,
			price.isInverted ? rangeErrorId : null,
		].filter((id) => id !== null);

		return (
			<div className="flex flex-col gap-2">
				<Label htmlFor={ids[edge].input}>{PRICE_LABELS[edge]}</Label>
				<Input
					id={ids[edge].input}
					type="text"
					inputMode="decimal"
					autoComplete="off"
					value={value}
					onChange={(event) => price.change(edge, event.target.value)}
					onBlur={price.commit}
					onKeyDown={(event) => {
						if (event.key === 'Enter') price.commit();
					}}
					aria-invalid={error !== null || price.isInverted || undefined}
					aria-describedby={
						describedBy.length > 0 ? describedBy.join(' ') : undefined
					}
					className="w-28"
				/>
			</div>
		);
	};

	return (
		<div
			role="group"
			aria-label={PRODUCTS_COPY.filters}
			className={cn('flex flex-col gap-2', className)}
		>
			<div className="flex flex-wrap items-end gap-4">
				<FilterSelect
					label={PRODUCTS_COPY.enrichment}
					anyLabel={PRODUCTS_COPY.anyEnrichment}
					values={PRODUCT_ENRICHMENT_STATUSES}
					labels={ENRICHMENT_FILTER_LABELS}
					value={enrichment}
					onChange={onEnrichmentChange}
				/>
				<FilterSelect
					label={PRODUCTS_COPY.category}
					anyLabel={PRODUCTS_COPY.anyCategory}
					values={PRODUCT_CATEGORIES}
					labels={CATEGORY_LABELS}
					value={category}
					onChange={onCategoryChange}
				/>
				<div className="flex gap-4">
					{priceInput('min')}
					{priceInput('max')}
				</div>
				{canClear ? <ClearFiltersButton onClick={onClear} /> : null}
			</div>
			{EDGES.map((edge) => {
				const { error } = price.inputs[edge];
				return error === null ? null : (
					<Text
						key={edge}
						id={ids[edge].error}
						role="alert"
						className="text-destructive-text"
					>
						{PRICE_ERRORS[error](PRICE_LABELS[edge])}
					</Text>
				);
			})}
			{price.isInverted ? (
				<Text id={rangeErrorId} role="alert" className="text-destructive-text">
					{PRODUCTS_COPY.priceInverted}
				</Text>
			) : null}
		</div>
	);
}
