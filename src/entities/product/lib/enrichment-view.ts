import type { BadgeTone } from '@/shared/ui';

import {
	CATEGORY_LABELS,
	ENRICHMENT_STATE_LABELS,
	ENRICHMENT_STATE_TONES,
	type EnrichmentState,
} from '../config/product-labels';
import type { Category } from '../model/category';
import type { Product } from '../model/product';

/** What a product's enrichment cell shows. */
export type EnrichmentView = {
	/** `unknown` only for an enrichment status this app doesn't know yet. */
	state: EnrichmentState | 'unknown';
	/** The category's label when `READY`; otherwise the state's text. */
	label: string;
	tone: BadgeTone;
	/** `READY` only. */
	category: Category | null;
	/** The tag chips: `READY` only, and possibly none. */
	tags: string[];
	/** Why it failed, written for the owner; `FAILED` only, and may be `null`. */
	reason: string | null;
};

/**
 * A product's enrichment (PROD-05; `docs/relay/domain.md` §5): `PENDING` →
 * "Not enriched yet"; `READY` → the category as a badge and the tags as chips;
 * `FAILED` → "Couldn't categorise" with the API's `error`.
 *
 * @param product - Its `enrichment`.
 * @returns The state, the label and tone of its badge, the category and tags
 *   when `READY`, and the failure reason when `FAILED`.
 */
export function enrichmentView(
	product: Pick<Product, 'enrichment'>,
): EnrichmentView {
	const { enrichment } = product;

	switch (enrichment.status) {
		case 'PENDING':
			return {
				state: 'pending',
				label: ENRICHMENT_STATE_LABELS.pending,
				tone: ENRICHMENT_STATE_TONES.pending,
				category: null,
				tags: [],
				reason: null,
			};
		case 'READY':
			return {
				state: 'ready',
				// A category added to the API after this build shows as it is.
				label: CATEGORY_LABELS[enrichment.category] ?? enrichment.category,
				tone: ENRICHMENT_STATE_TONES.ready,
				category: enrichment.category,
				tags: enrichment.tags,
				reason: null,
			};
		case 'FAILED':
			return {
				state: 'failed',
				label: ENRICHMENT_STATE_LABELS.failed,
				tone: ENRICHMENT_STATE_TONES.failed,
				category: null,
				tags: [],
				reason: enrichment.error,
			};
	}

	// A status added to the API after this build: show it as it is, not as a guess.
	return {
		state: 'unknown',
		label: String((enrichment as { status: unknown }).status),
		tone: 'neutral',
		category: null,
		tags: [],
		reason: null,
	};
}
