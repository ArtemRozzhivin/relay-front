import type { Category } from './category';

export type PendingProductImage = { status: 'PENDING' };

export type ReadyProductImage = {
	status: 'READY';
	thumb: string;
	medium: string;
	large: string;
};

export type FailedProductImage = { status: 'FAILED'; error: string | null };

export type ProductImage =
	PendingProductImage | ReadyProductImage | FailedProductImage;

export type PendingProductEnrichment = { status: 'PENDING' };

export type ReadyProductEnrichment = {
	status: 'READY';
	category: Category;
	tags: string[];
};

export type FailedProductEnrichment = {
	status: 'FAILED';
	error: string | null;
};

export type ProductEnrichment =
	PendingProductEnrichment | ReadyProductEnrichment | FailedProductEnrichment;

export type Product = {
	id: string;
	userId: string;
	sku: string;
	name: string;
	description: string | null;
	priceCents: number;
	currency: string;
	// The seller's raw link, untrusted: never render it.
	imageUrl: string | null;
	image: ProductImage | null;
	enrichment: ProductEnrichment;
	createdAt: string;
	updatedAt: string;
};
