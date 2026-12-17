import { type JSX, memo, type MouseEvent } from 'react';
import { Sparkles } from 'lucide-react';

import {
	descriptionView,
	EnrichmentStatus,
	ImageStatus,
	PriceLabel,
	type Product,
	ProductThumbnail,
} from '@/entities/product';

import { rowActivation, TableCell, TableRow, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';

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
	// A dialog has no new tab to open, so a modified click opens it here too.
	const openFromRow = (event: MouseEvent<HTMLTableRowElement>): void => {
		if (rowActivation(event) !== 'none') onOpen(product.id);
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
						<Text
							as="span"
							size="xs"
							variant="secondary"
							className="inline-flex items-center gap-1"
						>
							<Sparkles aria-hidden="true" className="size-3" />
							{PRODUCTS_COPY.aiDescriptionMarker}
						</Text>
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
