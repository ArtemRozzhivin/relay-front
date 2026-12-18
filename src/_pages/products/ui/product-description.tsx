'use client';

import { type JSX, useRef } from 'react';

import type { DescriptionView } from '@/entities/product';

import { CopyButton, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';
import { AiMark } from './ai-mark';

const COPY = PRODUCTS_COPY.details;

type ProductDescriptionProps = {
	view: DescriptionView;
};

export function ProductDescription({
	view,
}: ProductDescriptionProps): JSX.Element {
	const textRef = useRef<HTMLSpanElement>(null);

	if (view.source === 'none') {
		return (
			<Text as="span" variant="secondary">
				{COPY.noDescription}
			</Text>
		);
	}

	const text = (
		<Text as="span" className="whitespace-pre-line wrap-anywhere">
			<span ref={textRef}>{view.text}</span>
		</Text>
	);

	if (view.source === 'own') return text;

	return (
		<div className="flex flex-col gap-1">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<AiMark>{COPY.generatedDescriptionNote}</AiMark>
				<CopyButton
					value={view.text}
					targetRef={textRef}
					label={COPY.copyDescription}
					showLabel
				/>
			</div>
			{text}
		</div>
	);
}
