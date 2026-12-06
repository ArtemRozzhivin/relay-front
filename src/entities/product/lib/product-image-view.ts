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
	src: string | null;
	reason: string | null;
};

export type ProductImageViewContext = {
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

	// Reachable when the API adds a status after this build.
	return {
		state: 'unknown',
		label: String((image as { status: unknown }).status),
		tone: 'neutral',
		src: null,
		reason: null,
	};
}
