'use client';

import { type JSX, memo, type MouseEvent } from 'react';

import {
	descriptionView,
	EnrichmentStatus,
	ImageStatus,
	PriceLabel,
	type Product,
	ProductThumbnail,
} from '@/entities/product';

import { useFocusRescue } from '@/shared/lib/hooks';
import {
	Checkbox,
	rowActivation,
	TableCell,
	TableRow,
	Text,
} from '@/shared/ui';

import { PRODUCTS_COPY, selectProduct } from '../config';
import { AiMark } from './ai-mark';

type ProductRowProps = {
	product: Product;
	selected: boolean;
	processing: boolean;
	onSelect: (sku: string, checked: boolean) => void;
	onOpen: (productId: string) => void;
	onExpired: () => void;
};

export const ProductRow = memo(function ProductRow({
	product,
	selected,
	processing,
	onSelect,
	onOpen,
	onExpired,
}: ProductRowProps): JSX.Element {
	// A search or a refetch can take the row away while its name holds focus.
	const rescueFocus = useFocusRescue<HTMLTableRowElement>();
	// A dialog has no new tab to open, so a modified click opens it here too.
	const openFromRow = (event: MouseEvent<HTMLTableRowElement>): void => {
		if (rowActivation(event) !== 'none') onOpen(product.id);
	};

	return (
		<TableRow
			ref={rescueFocus}
			data-state={selected ? 'selected' : undefined}
			className="cursor-pointer data-[state=selected]:bg-primary/6 data-[state=selected]:hover:bg-primary/10"
			onClick={openFromRow}
		>
			{/* A click that misses the box still lands in its cell: it mustn't open the product. */}
			<TableCell className="w-px" onClick={(event) => event.stopPropagation()}>
				<Checkbox
					checked={selected}
					onCheckedChange={(checked) => onSelect(product.sku, checked === true)}
					aria-label={selectProduct(product.sku)}
				/>
			</TableCell>
			<TableCell className="w-full py-1.5">
				<div className="flex items-center gap-3">
					{/* Decorative here: the product's name is in the same row. */}
					<ProductThumbnail
						image={product.image}
						alt=""
						onExpired={onExpired}
					/>
					<div className="flex min-w-0 flex-col items-start">
						<button
							type="button"
							aria-haspopup="dialog"
							onClick={() => onOpen(product.id)}
							className="block max-w-40 truncate rounded-sm text-left font-medium text-foreground underline-offset-4 hover:underline sm:max-w-xs xl:max-w-md"
						>
							{product.name}
						</button>
						<div className="flex items-center gap-3">
							<Text
								as="span"
								size="xs"
								variant="secondary"
								className="font-mono"
							>
								{product.sku}
							</Text>
							{descriptionView(product).source === 'generated' ? (
								<AiMark>
									{/* A phone keeps the icon alone, so the price column stays on screen. */}
									<span className="max-sm:sr-only">
										{PRODUCTS_COPY.generatedDescriptionMarker}
									</span>
								</AiMark>
							) : null}
						</div>
					</div>
				</div>
			</TableCell>
			<TableCell className="text-right">
				<PriceLabel
					priceCents={product.priceCents}
					currency={product.currency}
				/>
			</TableCell>
			<TableCell>
				<EnrichmentStatus
					enrichment={product.enrichment}
					tagsAs="line"
					className="max-w-xs"
				/>
			</TableCell>
			<TableCell>
				<ImageStatus image={product.image} processing={processing} />
			</TableCell>
		</TableRow>
	);
});
