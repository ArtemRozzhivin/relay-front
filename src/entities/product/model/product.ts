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

export const PRODUCT_GENDERS = ['male', 'female', 'unisex'] as const;

export type Gender = (typeof PRODUCT_GENDERS)[number];

export const PRODUCT_AGE_GROUPS = [
	'adult',
	'kids',
	'toddler',
	'infant',
	'newborn',
] as const;

export type AgeGroup = (typeof PRODUCT_AGE_GROUPS)[number];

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

export const PRODUCT_ENRICHMENT_STATUSES = [
	'PENDING',
	'READY',
	'FAILED',
] as const satisfies readonly ProductEnrichment['status'][];

export type ProductEnrichmentStatus =
	(typeof PRODUCT_ENRICHMENT_STATUSES)[number];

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
