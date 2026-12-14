import type { BadgeTone } from '@/shared/ui';

import {
	ENRICHMENT_STATE_LABELS,
	ENRICHMENT_STATE_TONES,
	type EnrichmentState,
} from '../config/product-labels';
import type { Category } from '../model/category';
import type { Product } from '../model/product';
import { categoryLabel } from './category-label';

export type EnrichmentView = {
	state: EnrichmentState | 'unknown';
	label: string;
	tone: BadgeTone;
	category: Category | null;
	tags: string[];
	reason: string | null;
};

function view(
	state: EnrichmentState,
	label: string,
	extra: Partial<Pick<EnrichmentView, 'category' | 'tags' | 'reason'>> = {},
): EnrichmentView {
	return {
		state,
		label,
		tone: ENRICHMENT_STATE_TONES[state],
		category: extra.category ?? null,
		tags: extra.tags ?? [],
		reason: extra.reason ?? null,
	};
}

export function enrichmentView(
	product: Pick<Product, 'enrichment'>,
): EnrichmentView {
	const { enrichment } = product;

	switch (enrichment.status) {
		case 'PENDING':
			return view('pending', ENRICHMENT_STATE_LABELS.pending);
		case 'READY':
			return view('ready', categoryLabel(enrichment.category), {
				category: enrichment.category,
				tags: enrichment.tags,
			});
		case 'FAILED':
			return view('failed', ENRICHMENT_STATE_LABELS.failed, {
				reason: enrichment.error,
			});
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
