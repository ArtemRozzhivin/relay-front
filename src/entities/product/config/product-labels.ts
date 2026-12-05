import type { BadgeTone } from '@/shared/ui';

import type { Category } from '../model/category';

/**
 * UI names of the 12 categories, in one map (PROD-06, X-FMT-02): the category
 * badge, a filter, the detail view.
 */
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

/**
 * What a product's image shows (PROD-04; `docs/relay/domain.md` §5). Two
 * states share the API's `PENDING`: Processing while a pipeline runs, Not
 * processed otherwise.
 */
export const PRODUCT_IMAGE_STATES = [
	'none',
	'processing',
	'not-processed',
	'ready',
	'failed',
] as const;

export type ProductImageState = (typeof PRODUCT_IMAGE_STATES)[number];

/** The placeholder's text, and the image status column's. */
export const PRODUCT_IMAGE_STATE_LABELS: Record<ProductImageState, string> = {
	none: 'No image',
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

/** What a product's enrichment shows (PROD-05; `docs/relay/domain.md` §5). */
export const ENRICHMENT_STATES = ['pending', 'ready', 'failed'] as const;

export type EnrichmentState = (typeof ENRICHMENT_STATES)[number];

/**
 * The text for a state with no category to show. A `READY` enrichment shows
 * its category's label instead (`CATEGORY_LABELS`).
 */
export const ENRICHMENT_STATE_LABELS: Record<
	Exclude<EnrichmentState, 'ready'>,
	string
> = {
	pending: 'Not enriched yet',
	failed: "Couldn't categorise",
};

/**
 * A `READY` enrichment's badge is its category: a fact about the product, not
 * a job's outcome, so it takes the neutral tone.
 */
export const ENRICHMENT_STATE_TONES: Record<EnrichmentState, BadgeTone> = {
	pending: 'waiting',
	ready: 'neutral',
	failed: 'failed',
};
