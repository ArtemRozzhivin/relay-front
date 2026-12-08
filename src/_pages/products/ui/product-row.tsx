import type { JSX, MouseEvent } from 'react';

import {
	EnrichmentStatus,
	ImageStatus,
	PriceLabel,
	type Product,
	ProductThumbnail,
} from '@/entities/product';

import { TableCell, TableRow, Text } from '@/shared/ui';

type ProductRowProps = {
	product: Product;
	processing: boolean;
	onOpen: (productId: string) => void;
	onExpired: () => void;
};

export function ProductRow({
	product,
	processing,
	onOpen,
	onExpired,
}: ProductRowProps): JSX.Element {
	const openFromRow = (event: MouseEvent<HTMLTableRowElement>): void => {
		// The name button opens it already; a status badge's button shows its reason instead.
		if (event.target instanceof Element && event.target.closest('a, button')) {
			return;
		}
		// Dragging to select text in a row ends in a click too.
		if (window.getSelection()?.isCollapsed === false) return;
		onOpen(product.id);
	};

	return (
		<TableRow className="cursor-pointer" onClick={openFromRow}>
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
				<button
					type="button"
					aria-haspopup="dialog"
					onClick={() => onOpen(product.id)}
					className="rounded-sm text-left font-medium text-primary-text underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
				>
					{product.name}
				</button>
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
				<ImageStatus image={product.image} pipelineRunning={processing} />
			</TableCell>
		</TableRow>
	);
}
