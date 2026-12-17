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

export type Gender = 'male' | 'female' | 'unisex';

export type AgeGroup = 'adult' | 'kids' | 'toddler' | 'infant' | 'newborn';

export type ProductAttributes = {
	brand: string | null;
	color: string | null;
	material: string | null;
	size: string | null;
	gender: Gender | null;
	ageGroup: AgeGroup | null;
};

export type ProductSeo = { title: string; description: string };

export type ReadyProductEnrichment = {
	status: 'READY';
	category: Category;
	tags: string[];
	attributes: ProductAttributes;
	seo: ProductSeo;
	generatedDescription: string | null;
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
