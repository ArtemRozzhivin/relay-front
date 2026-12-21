import type { JSX } from 'react';

import {
	descriptionView,
	EnrichmentStatus,
	hasFailedImageOrCategory,
	hasPendingImageOrCategory,
	ImageStatus,
	PriceLabel,
	type Product,
	ProductThumbnail,
} from '@/entities/product';

import { type Fact, FactList, Modal, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';
import { OpenLargeImageLink } from './open-large-image-link';
import { ProductAttributesList } from './product-attributes-list';
import { ProductDescription } from './product-description';
import { SeoListing } from './seo-listing';
import { StatusExplainer } from './status-explainer';

const COPY = PRODUCTS_COPY.details;

const DETAIL_FACTS_CLASS_NAME =
	'min-w-0 flex-1 grid-cols-2 gap-y-4 sm:grid-cols-2 lg:grid-cols-2';

const SECTION_CLASS_NAME = 'border-t border-border pt-5';

type ProductDetailsModalProps = {
	product: Product;
	processing: boolean;
	onExpired: () => void;
	onClose: () => void;
};

export function ProductDetailsModal({
	product,
	processing,
	onExpired,
	onClose,
}: ProductDetailsModalProps): JSX.Element {
	const { image, enrichment } = product;
	const facts: Fact[] = [
		{
			key: 'sku',
			label: COPY.sku,
			value: (
				<Text as="span" className="font-mono">
					{product.sku}
				</Text>
			),
		},
		{
			key: 'price',
			label: COPY.price,
			value: (
				<PriceLabel
					priceCents={product.priceCents}
					currency={product.currency}
				/>
			),
		},
		{
			key: 'enrichment',
			label: COPY.enrichment,
			value: <EnrichmentStatus enrichment={enrichment} reasonAs="text" />,
			wide: true,
		},
		{
			key: 'image',
			label: COPY.image,
			value: (
				<ImageStatus image={image} processing={processing} reasonAs="text" />
			),
			wide: true,
		},
	];

	return (
		<Modal open onClose={onClose} title={product.name} size="2xl" align="left">
			<div className="flex flex-col gap-5">
				<div className="flex flex-col gap-5 sm:flex-row sm:items-start">
					<div className="flex flex-col items-center gap-2">
						<ProductThumbnail
							image={image}
							alt={product.name}
							size="medium"
							onExpired={onExpired}
						/>
						{image?.status === 'READY' ? (
							<OpenLargeImageLink
								productId={product.id}
								href={image.large}
								onExpired={onExpired}
							/>
						) : null}
					</div>
					<FactList facts={facts} className={DETAIL_FACTS_CLASS_NAME} />
				</div>
				<ProductDescription
					view={descriptionView(product)}
					className={SECTION_CLASS_NAME}
				/>
				{enrichment.status === 'READY' ? (
					<>
						<ProductAttributesList
							attributes={enrichment.attributes}
							className={SECTION_CLASS_NAME}
						/>
						<SeoListing seo={enrichment.seo} className={SECTION_CLASS_NAME} />
					</>
				) : null}
				<StatusExplainer
					failed={hasFailedImageOrCategory(product)}
					pending={hasPendingImageOrCategory(product)}
					className={SECTION_CLASS_NAME}
				/>
			</div>
		</Modal>
	);
}
