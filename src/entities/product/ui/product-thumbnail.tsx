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

import { createHeldImageLinks, imagePath } from '../lib/held-image-links';
import type { Product } from '../model/product';

type ProductImageSize = 'thumb' | 'medium' | 'large';

interface ProductThumbnailProps {
	image: Product['image'];
	alt: string;
	size?: ProductImageSize;
	onExpired?: () => void;
	className?: string;
}

const thumbnailBox = cva(
	'flex shrink-0 items-center justify-center overflow-hidden border bg-muted',
	{
		variants: {
			size: {
				thumb: 'size-10 rounded-sm',
				medium: 'size-72 rounded-lg',
				large: 'size-96 rounded-lg',
			},
		},
		defaultVariants: { size: 'thumb' },
	},
);

// A row's square is too small to letterbox in: it is filled, and the dialog shows the whole picture.
const thumbnailImage = cva('size-full', {
	variants: {
		size: {
			thumb: 'object-cover',
			medium: 'object-contain',
			large: 'object-contain',
		},
	},
	defaultVariants: { size: 'thumb' },
});

const placeholderIcon = cva('', {
	variants: {
		size: { thumb: 'size-4', medium: 'size-10', large: 'size-12' },
	},
	defaultVariants: { size: 'thumb' },
});

type Attempt = {
	src: string;
	incoming: string;
	status: 'loading' | 'loaded' | 'failed';
};

// Every thumbnail of the largest catalogue (5 000 products) fits; links carry signatures, so no more.
const heldLinks = createHeldImageLinks(5_000);

const attemptFor = (incoming: string): Attempt => ({
	src: heldLinks.get(incoming) ?? incoming,
	incoming,
	status: 'loading',
});

function nextAttempt(
	attempt: Attempt | null,
	incoming: string | null,
): Attempt | null {
	if (incoming === null) return null;
	if (attempt === null || imagePath(incoming) !== imagePath(attempt.src)) {
		return attemptFor(incoming);
	}
	if (attempt.incoming === incoming) return attempt;
	// The API re-signs the same picture on every GET; a link that never loaded may expire first.
	return attempt.status === 'loaded'
		? { ...attempt, incoming }
		: { src: incoming, incoming, status: 'loading' };
}

export function ProductThumbnail({
	image,
	alt,
	size = 'thumb',
	onExpired,
	className,
}: ProductThumbnailProps): JSX.Element {
	const incoming = image?.status === 'READY' ? image[size] : null;
	const [attempt, setAttempt] = useState(() => nextAttempt(null, incoming));
	const reportedSrc = useRef<string | null>(null);

	const next = nextAttempt(attempt, incoming);
	if (next !== attempt) setAttempt(next);
	const shown = next !== null && next.status !== 'failed' ? next : null;

	const handleLoad = () => {
		if (shown === null) return;
		heldLinks.hold(shown.src);
		if (shown.status === 'loading') setAttempt({ ...shown, status: 'loaded' });
	};

	const handleError = () => {
		// A ref, not state: error events batched into one render must still report once.
		if (shown === null || reportedSrc.current === shown.src) return;
		reportedSrc.current = shown.src;
		heldLinks.drop(shown.src);
		if (shown.src !== shown.incoming) {
			// A held link can outlive its signature; the link in props is newer, so it goes first.
			setAttempt({
				src: shown.incoming,
				incoming: shown.incoming,
				status: 'loading',
			});
			return;
		}
		setAttempt({ ...shown, status: 'failed' });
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
					onLoad={handleLoad}
					onError={handleError}
					className={thumbnailImage({ size })}
				/>
			) : image?.status === 'FAILED' ? (
				<FailedPlaceholder
					reason={image.error}
					iconClassName={placeholderIcon({ size })}
				/>
			) : (
				<ImagePlaceholder iconClassName={placeholderIcon({ size })} />
			)}
		</div>
	);
}

function FailedPlaceholder({
	reason,
	iconClassName,
}: {
	reason: string | null;
	iconClassName: string;
}): JSX.Element {
	const placeholder = (
		<ImagePlaceholder icon={ImageOff} iconClassName={iconClassName} />
	);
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
