import type { JSX } from 'react';

import {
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
	const description =
		product.description === null || product.description.trim() === ''
			? null
			: product.description;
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
				<ImageStatus
					image={image}
					pipelineRunning={processing}
					reasonAs="text"
				/>
			),
		},
		{
			key: 'description',
			label: COPY.description,
			value: (
				<Text
					as="span"
					className="font-normal whitespace-pre-line"
					variant={description === null ? 'secondary' : 'base'}
				>
					{description ?? COPY.noDescription}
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
							<Text as="span" size="sm">
								<a
									href={image.large}
									target="_blank"
									rel="noreferrer"
									className="font-medium text-primary-text underline-offset-4 hover:underline"
								>
									{COPY.openLarge}
									<span className="sr-only">{COPY.newTab}</span>
								</a>
							</Text>
						) : null}
					</div>
					<FactList facts={facts} className={DETAIL_FACTS_CLASS_NAME} />
				</div>
				<StatusExplainer
					failed={hasFailedImageOrCategory(product)}
					pending={hasPendingImageOrCategory(product)}
				/>
			</div>
		</Modal>
	);
}
