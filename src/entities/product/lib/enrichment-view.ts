import type { BadgeTone } from '@/shared/ui';

import {
	CATEGORY_LABELS,
	ENRICHMENT_STATE_LABELS,
	ENRICHMENT_STATE_TONES,
	type EnrichmentState,
} from '../config/product-labels';
import type { Category } from '../model/category';
import type { Product } from '../model/product';

export type EnrichmentView = {
	state: EnrichmentState | 'unknown';
	label: string;
	tone: BadgeTone;
	category: Category | null;
	tags: string[];
	reason: string | null;
};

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
				// Covers a category the API adds after this build.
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

	// Reachable when the API adds a status after this build.
	return {
		state: 'unknown',
		label: String((enrichment as { status: unknown }).status),
		tone: 'neutral',
		category: null,
		tags: [],
		reason: null,
	};
}
