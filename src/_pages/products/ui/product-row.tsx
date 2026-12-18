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
import { rowActivation, TableCell, TableRow, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';
import { AiMark } from './ai-mark';

type ProductRowProps = {
	product: Product;
	processing: boolean;
	onOpen: (productId: string) => void;
	onExpired: () => void;
};

export const ProductRow = memo(function ProductRow({
	product,
	processing,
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
			className="cursor-pointer"
			onClick={openFromRow}
		>
			<TableCell>
				{/* Decorative here: the product's name is in the same row. */}
				<ProductThumbnail image={product.image} alt="" onExpired={onExpired} />
			</TableCell>
			<TableCell>
				<Text as="span" className="font-mono">
					{product.sku}
				</Text>
			</TableCell>
			<TableCell>
				<div className="flex flex-col items-start gap-1">
					<button
						type="button"
						aria-haspopup="dialog"
						onClick={() => onOpen(product.id)}
						className="rounded-sm text-left font-medium text-primary-text underline-offset-4 hover:underline"
					>
						{product.name}
					</button>
					{descriptionView(product).source === 'generated' ? (
						<AiMark>{PRODUCTS_COPY.generatedDescriptionMarker}</AiMark>
					) : null}
				</div>
			</TableCell>
			<TableCell>
				<PriceLabel
					priceCents={product.priceCents}
					currency={product.currency}
				/>
			</TableCell>
			<TableCell>
				<EnrichmentStatus
					enrichment={product.enrichment}
					className="max-w-xs"
				/>
			</TableCell>
			<TableCell>
				<ImageStatus image={product.image} processing={processing} />
			</TableCell>
		</TableRow>
	);
});
