import type { JSX } from 'react';

import { productImageView } from '../lib/product-image-view';
import type { Product } from '../model/product';
import { type ReasonDisplay, StatusWithReason } from './status-with-reason';

interface ImageStatusProps {
	image: Product['image'];
	pipelineRunning: boolean;
	reasonAs?: ReasonDisplay;
	className?: string;
}

export function ImageStatus({
	image,
	pipelineRunning,
	reasonAs = 'tooltip',
	className,
}: ImageStatusProps): JSX.Element {
	const { label, tone, reason } = productImageView(
		{ image },
		{ pipelineRunning },
	);

	return (
		<StatusWithReason
			label={label}
			tone={tone}
			reason={reason}
			reasonAs={reasonAs}
			className={className}
		/>
	);
}
