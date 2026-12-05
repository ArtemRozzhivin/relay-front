import type { BadgeTone } from '@/shared/ui';

import {
	PRODUCT_IMAGE_STATE_LABELS,
	PRODUCT_IMAGE_STATE_TONES,
	type ProductImageState,
} from '../config/product-labels';
import type { Product } from '../model/product';

/** What a product's image cell or placeholder shows. */
export type ProductImageView = {
	/** `unknown` only for an image status this app doesn't know yet. */
	state: ProductImageState | 'unknown';
	/** The placeholder's text, or the status column's; always set. */
	label: string;
	tone: BadgeTone;
	/**
	 * The thumbnail to render: `image.thumb` when `READY`, else `null`. Never
	 * the seller's `imageUrl` (PROD-07).
	 */
	src: string | null;
	/** Why it failed, for the placeholder's tooltip; `FAILED` only, and may be `null`. */
	reason: string | null;
};

export type ProductImageViewContext = {
	/**
	 * Whether a pipeline is running for the account (PROD-15): a `PENDING`
	 * image is then Processing, otherwise Not processed.
	 */
	pipelineRunning: boolean;
};

function view(
	state: ProductImageState,
	extra: Partial<Pick<ProductImageView, 'src' | 'reason'>> = {},
): ProductImageView {
	return {
		state,
		label: PRODUCT_IMAGE_STATE_LABELS[state],
		tone: PRODUCT_IMAGE_STATE_TONES[state],
		src: extra.src ?? null,
		reason: extra.reason ?? null,
	};
}

/**
 * A product's image for a list row (PROD-04; `docs/relay/domain.md` §5):
 * `null` → No image; `PENDING` → Processing while a pipeline runs, Not
 * processed otherwise; `READY` → the 200 px `thumb`; `FAILED` → a broken-image
 * placeholder with the API's `error` as its tooltip.
 *
 * It reads `image` only, never `imageUrl`: the seller's raw link is untrusted
 * and must not be rendered (PROD-07). A detail view takes `medium` or `large`
 * from `product.image` itself.
 *
 * @param product - Its `image`.
 * @param context - Whether a pipeline is running.
 * @returns The state, its label and tone, the thumbnail link when there is
 *   one, and the failure reason.
 */
export function productImageView(
	product: Pick<Product, 'image'>,
	{ pipelineRunning }: ProductImageViewContext,
): ProductImageView {
	const { image } = product;

	if (image === null) return view('none');

	switch (image.status) {
		case 'PENDING':
			return view(pipelineRunning ? 'processing' : 'not-processed');
		case 'READY':
			return view('ready', { src: image.thumb });
		case 'FAILED':
			return view('failed', { reason: image.error });
	}

	// A status added to the API after this build: show it as it is, not as a guess.
	return {
		state: 'unknown',
		label: String((image as { status: unknown }).status),
		tone: 'neutral',
		src: null,
		reason: null,
	};
}
