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
import { GeneratedDescription } from './generated-description';
import { OpenLargeImageLink } from './open-large-image-link';
import { ProductAttributesList } from './product-attributes-list';
import { SearchListing } from './search-listing';
import { StatusExplainer } from './status-explainer';

const COPY = PRODUCTS_COPY.details;

const DETAIL_FACTS_CLASS_NAME =
	'min-w-0 flex-1 grid-cols-1 gap-y-4 sm:grid-cols-1 lg:grid-cols-1';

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
	const description = descriptionView(product);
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
			key: 'category',
			label: COPY.category,
			value: <EnrichmentStatus enrichment={enrichment} reasonAs="text" />,
		},
		{
			key: 'image',
			label: COPY.image,
			value: (
				<ImageStatus image={image} processing={processing} reasonAs="text" />
			),
		},
		{
			key: 'description',
			label: COPY.description,
			value:
				description.source === 'generated' ? (
					<GeneratedDescription text={description.text} />
				) : (
					<Text
						as="span"
						className="font-normal whitespace-pre-line"
						variant={description.source === 'none' ? 'secondary' : 'base'}
					>
						{description.source === 'own'
							? description.text
							: COPY.noDescription}
					</Text>
				),
		},
	];

	return (
		<Modal open onClose={onClose} title={product.name} size="2xl" align="left">
			<div className="flex flex-col gap-6">
				<div className="flex flex-col gap-6 sm:flex-row sm:items-start">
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
				{enrichment.status === 'READY' ? (
					<>
						<ProductAttributesList attributes={enrichment.attributes} />
						<SearchListing seo={enrichment.seo} />
					</>
				) : null}
				<StatusExplainer
					failed={hasFailedImageOrCategory(product)}
					pending={hasPendingImageOrCategory(product)}
				/>
			</div>
		</Modal>
	);
}
