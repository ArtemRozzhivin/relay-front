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

const PRICE_PLACEHOLDERS: Record<PriceEdge, string> = {
	min: PRODUCTS_COPY.priceMinPlaceholder,
	max: PRODUCTS_COPY.priceMaxPlaceholder,
};

const PRICE_ERRORS: Record<PriceInputError, (label: string) => string> = {
	format: priceFormat,
	negative: priceNegative,
	tooHigh: priceTooHigh,
};

const EDGES: readonly PriceEdge[] = ['min', 'max'];

const SELECT_CLASS_NAME = 'sm:w-auto';

type ProductsFilterBarProps = {
	enrichment: ProductEnrichmentStatus | undefined;
	category: Category | undefined;
	price: Pick<
		UsePriceRangeDraftReturn,
		'inputs' | 'isInverted' | 'change' | 'commit'
	>;
	canClear: boolean;
	controlsId: string;
	collapsed: boolean;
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
	controlsId,
	collapsed,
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
	const hasError =
		price.isInverted || EDGES.some((edge) => price.inputs[edge].error !== null);

	const priceInput = (edge: PriceEdge): JSX.Element => {
		const { value, error } = price.inputs[edge];
		const describedBy = [
			error === null ? null : ids[edge].error,
			price.isInverted ? rangeErrorId : null,
		].filter((id) => id !== null);

		return (
			<>
				<Label htmlFor={ids[edge].input} className="sr-only">
					{PRICE_LABELS[edge]}
				</Label>
				<Input
					id={ids[edge].input}
					type="text"
					inputMode="decimal"
					autoComplete="off"
					placeholder={PRICE_PLACEHOLDERS[edge]}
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
					className="min-w-0 flex-1 tabular-nums sm:w-24 sm:flex-none"
				/>
			</>
		);
	};

	return (
		<div
			role="group"
			aria-label={PRODUCTS_COPY.filters}
			// Folded, it still shows an invalid price's message: it says why the list ignores that price.
			className={cn(
				'flex flex-col gap-2',
				collapsed && !hasError && 'max-lg:hidden',
				className,
			)}
		>
			<div
				id={controlsId}
				className={cn(
					'flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:gap-3',
					collapsed && 'max-lg:hidden',
				)}
			>
				<FilterSelect
					label={PRODUCTS_COPY.enrichment}
					anyLabel={PRODUCTS_COPY.anyEnrichment}
					values={PRODUCT_ENRICHMENT_STATUSES}
					labels={ENRICHMENT_FILTER_LABELS}
					value={enrichment}
					onChange={onEnrichmentChange}
					labelPosition="inside"
					className={SELECT_CLASS_NAME}
				/>
				<FilterSelect
					label={PRODUCTS_COPY.category}
					anyLabel={PRODUCTS_COPY.anyCategory}
					values={PRODUCT_CATEGORIES}
					labels={CATEGORY_LABELS}
					value={category}
					onChange={onCategoryChange}
					labelPosition="inside"
					className={SELECT_CLASS_NAME}
				/>
				<div className="flex items-center gap-2">
					<Text as="span" variant="secondary" aria-hidden="true">
						{PRODUCTS_COPY.price}
					</Text>
					{priceInput('min')}
					<Text as="span" variant="secondary" aria-hidden="true">
						–
					</Text>
					{priceInput('max')}
				</div>
				{canClear ? (
					<ClearFiltersButton onClick={onClear} className="self-start" />
				) : null}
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
