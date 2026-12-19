'use client';

import { type ComponentProps, type JSX, useRef } from 'react';

import { PRODUCT_SEO_MAX_LENGTH, type ProductSeo } from '@/entities/product';

import { cn, withoutHiddenCharacters } from '@/shared/lib';
import { CopyButton, H3, Text } from '@/shared/ui';

import {
	PRODUCTS_COPY,
	seoListingLength,
	seoListingLengthSpoken,
} from '../config';

const COPY = PRODUCTS_COPY.details;

type SeoField = keyof ProductSeo;

type SeoLine = Pick<
	ComponentProps<typeof Text>,
	'size' | 'variant' | 'className'
> & {
	copyLabel: string;
};

const SEO_LINES: Record<SeoField, SeoLine> = {
	title: {
		size: 'md',
		variant: 'base',
		className: 'font-medium',
		copyLabel: COPY.copySeoTitle,
	},
	description: {
		size: 'sm',
		variant: 'secondary',
		copyLabel: COPY.copySeoDescription,
	},
};

type SeoListingLineProps = {
	field: SeoField;
	text: string;
};

function SeoListingLine({ field, text }: SeoListingLineProps): JSX.Element {
	const textRef = useRef<HTMLSpanElement>(null);
	const { copyLabel, className, ...textStyle } = SEO_LINES[field];
	const maxLength = PRODUCT_SEO_MAX_LENGTH[field];

	return (
		<div className="flex items-start gap-2">
			<Text
				{...textStyle}
				className={cn('min-w-0 flex-1 wrap-anywhere', className)}
			>
				<span ref={textRef}>{text}</span>
			</Text>
			<div className="flex shrink-0 items-center gap-1">
				<Text as="span" size="xs" variant="secondary" className="tabular-nums">
					<span aria-hidden="true">
						{seoListingLength(text.length, maxLength)}
					</span>
					<span className="sr-only">
						{seoListingLengthSpoken(text.length, maxLength)}
					</span>
				</Text>
				<CopyButton value={text} targetRef={textRef} label={copyLabel} />
			</div>
		</div>
	);
}

type SeoListingProps = {
	seo: ProductSeo;
	className?: string;
};

export function SeoListing({ seo, className }: SeoListingProps): JSX.Element {
	return (
		<section className={cn('flex flex-col gap-3', className)}>
			<H3>{COPY.seoListing}</H3>
			<div className="flex flex-col gap-1 rounded-lg border border-border p-4">
				<SeoListingLine
					field="title"
					text={withoutHiddenCharacters(seo.title)}
				/>
				<SeoListingLine
					field="description"
					text={withoutHiddenCharacters(seo.description)}
				/>
			</div>
		</section>
	);
}
