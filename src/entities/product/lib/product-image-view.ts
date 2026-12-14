import type { BadgeTone } from '@/shared/ui';

import {
	PRODUCT_IMAGE_STATE_LABELS,
	PRODUCT_IMAGE_STATE_TONES,
	type ProductImageState,
} from '../config/product-labels';
import type { Product } from '../model/product';

export type ProductImageView = {
	state: ProductImageState | 'unknown';
	label: string;
	tone: BadgeTone;
	reason: string | null;
};

export type ProductImageViewContext = {
	processing: boolean;
};

function view(
	state: ProductImageState,
	reason: string | null = null,
): ProductImageView {
	return {
		state,
		label: PRODUCT_IMAGE_STATE_LABELS[state],
		tone: PRODUCT_IMAGE_STATE_TONES[state],
		reason,
	};
}

export function productImageView(
	product: Pick<Product, 'image'>,
	{ processing }: ProductImageViewContext,
): ProductImageView {
	const { image } = product;

	if (image === null) return view('none');

	switch (image.status) {
		case 'PENDING':
			return view(processing ? 'processing' : 'not-processed');
		case 'READY':
			return view('ready');
		case 'FAILED':
			return view('failed', image.error);
	}

	// Reachable when the API adds a status after this build.
	return {
		state: 'unknown',
		label: String((image as { status: unknown }).status),
		tone: 'neutral',
		reason: null,
	};
}
