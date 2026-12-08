import type { JSX, ReactNode } from 'react';

import {
	EnrichmentStatus,
	ImageStatus,
	PriceLabel,
	type Product,
	ProductThumbnail,
} from '@/entities/product';

import { Modal, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';
import { StatusExplainer } from './status-explainer';

const COPY = PRODUCTS_COPY.details;

function Detail({
	term,
	children,
}: {
	term: string;
	children: ReactNode;
}): JSX.Element {
	return (
		<div className="flex flex-col gap-1">
			<dt>
				<Text as="span" size="xs" variant="secondary">
					{term}
				</Text>
			</dt>
			<dd>{children}</dd>
		</div>
	);
}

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
					<dl className="flex min-w-0 flex-1 flex-col gap-4">
						<Detail term={COPY.sku}>
							<Text as="span" className="font-mono">
								{product.sku}
							</Text>
						</Detail>
						<Detail term={COPY.price}>
							<PriceLabel
								priceCents={product.priceCents}
								currency={product.currency}
							/>
						</Detail>
						<Detail term={COPY.category}>
							<EnrichmentStatus enrichment={enrichment} reasonAs="text" />
						</Detail>
						<Detail term={COPY.image}>
							<ImageStatus
								image={image}
								pipelineRunning={processing}
								reasonAs="text"
							/>
						</Detail>
						<Detail term={COPY.description}>
							<Text
								as="span"
								className="whitespace-pre-line"
								variant={description === null ? 'secondary' : 'base'}
							>
								{description ?? COPY.noDescription}
							</Text>
						</Detail>
					</dl>
				</div>
				<StatusExplainer
					failed={image?.status === 'FAILED' || enrichment.status === 'FAILED'}
					pending={
						image?.status === 'PENDING' || enrichment.status === 'PENDING'
					}
				/>
			</div>
		</Modal>
	);
}
