'use client';

import { type JSX, useRef } from 'react';

import type { DescriptionView } from '@/entities/product';

import { cn } from '@/shared/lib';
import { CopyButton, H3, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';
import { AiMark } from './ai-mark';

const COPY = PRODUCTS_COPY.details;

type ProductDescriptionProps = {
	view: DescriptionView;
	className?: string;
};

export function ProductDescription({
	view,
	className,
}: ProductDescriptionProps): JSX.Element {
	const textRef = useRef<HTMLSpanElement>(null);

	return (
		<section className={cn('flex flex-col gap-2', className)}>
			<div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1">
				<H3>{COPY.description}</H3>
				{view.source === 'generated' ? (
					<CopyButton
						value={view.text}
						targetRef={textRef}
						label={COPY.copyDescription}
						showLabel
					/>
				) : null}
			</div>
			{view.source === 'generated' ? (
				<AiMark>{COPY.generatedDescriptionNote}</AiMark>
			) : null}
			{view.source === 'none' ? (
				<Text variant="secondary">{COPY.noDescription}</Text>
			) : (
				<Text className="max-w-prose whitespace-pre-line wrap-anywhere">
					<span ref={textRef}>{view.text}</span>
				</Text>
			)}
		</section>
	);
}
