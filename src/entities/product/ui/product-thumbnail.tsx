'use client';

import { type JSX, useRef, useState } from 'react';
import { cva } from 'class-variance-authority';
import { ImageOff } from 'lucide-react';

import { cn } from '@/shared/lib';
import {
	ImagePlaceholder,
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/shared/ui';

import { productImageView } from '../lib/product-image-view';
import type { Product } from '../model/product';

export type ProductImageSize = 'thumb' | 'medium' | 'large';

interface ProductThumbnailProps {
	image: Product['image'];
	alt: string;
	size?: ProductImageSize;
	onExpired?: () => void;
	className?: string;
}

const thumbnailBox = cva(
	'flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted',
	{
		variants: {
			size: { thumb: 'size-12', medium: 'size-72', large: 'size-96' },
		},
		defaultVariants: { size: 'thumb' },
	},
);

type HeldLink = { src: string; failed: boolean };

const withoutQuery = (url: string): string => url.split('?', 1)[0];

// The API re-signs the same object on every GET, so a new query alone is not a new image.
function nextHeldLink(
	held: HeldLink | null,
	incoming: string | null,
): HeldLink | null {
	if (incoming === null) return null;
	if (
		held === null ||
		withoutQuery(incoming) !== withoutQuery(held.src) ||
		(held.failed && incoming !== held.src)
	) {
		return { src: incoming, failed: false };
	}
	return held;
}

export function ProductThumbnail({
	image,
	alt,
	size = 'thumb',
	onExpired,
	className,
}: ProductThumbnailProps): JSX.Element {
	const { state, reason } = productImageView(
		{ image },
		{ pipelineRunning: false },
	);
	const src = image?.status === 'READY' ? image[size] : null;
	const [held, setHeld] = useState(() => nextHeldLink(null, src));
	const reportedSrc = useRef<string | null>(null);

	const next = nextHeldLink(held, src);
	if (next !== held) setHeld(next);
	const shown = next !== null && !next.failed ? next : null;

	const handleError = () => {
		// A ref, not state: error events batched into one render must still report once.
		if (shown === null || reportedSrc.current === shown.src) return;
		reportedSrc.current = shown.src;
		setHeld({ ...shown, failed: true });
		onExpired?.();
	};

	return (
		<div className={cn(thumbnailBox({ size }), className)}>
			{shown !== null ? (
				// eslint-disable-next-line @next/next/no-img-element -- signed links change on every fetch; the optimiser would only cache a copy per signature
				<img
					src={shown.src}
					alt={alt}
					loading="lazy"
					decoding="async"
					onError={handleError}
					className="size-full object-contain"
				/>
			) : state === 'failed' ? (
				<FailedPlaceholder reason={reason} />
			) : (
				<ImagePlaceholder />
			)}
		</div>
	);
}

function FailedPlaceholder({ reason }: { reason: string | null }): JSX.Element {
	const placeholder = <ImagePlaceholder icon={ImageOff} />;
	if (reason === null) return placeholder;

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<div className="size-full">{placeholder}</div>
			</TooltipTrigger>
			<TooltipContent>{reason}</TooltipContent>
		</Tooltip>
	);
}
