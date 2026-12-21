import type { BadgeTone } from '@/shared/ui';

import type { Category } from '../model/category';
import type { AgeGroup, Gender } from '../model/product';

export const PRODUCT_FIELD_LABELS = {
	sku: 'SKU',
	name: 'Name',
	price: 'Price',
	currency: 'Currency',
	description: 'Description',
	image: 'Image',
} as const;

export const CATEGORY_LABELS: Record<Category, string> = {
	apparel: 'Apparel',
	footwear: 'Footwear',
	accessories: 'Accessories',
	beauty: 'Beauty',
	home: 'Home',
	kitchen: 'Kitchen',
	electronics: 'Electronics',
	toys: 'Toys',
	sports: 'Sports',
	books: 'Books',
	food: 'Food',
	other: 'Other',
};

export const GENDER_LABELS: Record<Gender, string> = {
	male: 'Male',
	female: 'Female',
	unisex: 'Unisex',
};

export const AGE_GROUP_LABELS: Record<AgeGroup, string> = {
	adult: 'Adults',
	kids: 'Kids',
	toddler: 'Toddlers',
	infant: 'Infants',
	newborn: 'Newborns',
};

export const PRODUCT_IMAGE_STATES = [
	'none',
	'processing',
	'not-processed',
	'ready',
	'failed',
] as const;

export type ProductImageState = (typeof PRODUCT_IMAGE_STATES)[number];

export const PRODUCT_IMAGE_STATE_LABELS: Record<ProductImageState, string> = {
	none: 'No image link',
	processing: 'Processing',
	'not-processed': 'Not processed',
	ready: 'Ready',
	failed: 'Image failed',
};

export const PRODUCT_IMAGE_STATE_TONES: Record<ProductImageState, BadgeTone> = {
	none: 'neutral',
	processing: 'running',
	'not-processed': 'waiting',
	ready: 'done',
	failed: 'failed',
};

export type ProductImagePlaceholder = 'none' | 'waiting' | 'failed';

export const PRODUCT_IMAGE_PLACEHOLDER_LABELS: Record<
	ProductImagePlaceholder,
	string
> = {
	none: 'No image link in the import',
	waiting: 'Image not processed yet',
	failed: PRODUCT_IMAGE_STATE_LABELS.failed,
};

export const ENRICHMENT_STATES = ['pending', 'ready', 'failed'] as const;

export type EnrichmentState = (typeof ENRICHMENT_STATES)[number];

export const ENRICHMENT_STATE_LABELS: Record<
	Exclude<EnrichmentState, 'ready'>,
	string
> = {
	pending: 'Not enriched yet',
	failed: "Couldn't enrich",
};

export const ENRICHMENT_STATE_TONES: Record<EnrichmentState, BadgeTone> = {
	pending: 'waiting',
	ready: 'neutral',
	failed: 'failed',
};
