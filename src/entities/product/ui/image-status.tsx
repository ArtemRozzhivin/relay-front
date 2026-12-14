import type { JSX } from 'react';

import { StatusBadge, type StatusDetailDisplay } from '@/shared/ui';

import { productImageView } from '../lib/product-image-view';
import type { Product } from '../model/product';

interface ImageStatusProps {
	image: Product['image'];
	pipelineRunning: boolean;
	reasonAs?: StatusDetailDisplay;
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
		<StatusBadge
			label={label}
			tone={tone}
			detail={reason}
			detailAs={reasonAs}
			className={className}
		/>
	);
}
