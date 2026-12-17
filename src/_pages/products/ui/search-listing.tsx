'use client';

import { type JSX, useRef } from 'react';

import { PRODUCT_SEO_MAX_LENGTH, type ProductSeo } from '@/entities/product';

import { cn } from '@/shared/lib';
import { CopyButton, H3, Text } from '@/shared/ui';

import {
	PRODUCTS_COPY,
	searchListingLength,
	searchListingLengthSpoken,
} from '../config';

const COPY = PRODUCTS_COPY.details;

type SearchListingLineProps = {
	text: string;
	maxLength: number;
	copyLabel: string;
	isTitle?: boolean;
};

function SearchListingLine({
	text,
	maxLength,
	copyLabel,
	isTitle = false,
}: SearchListingLineProps): JSX.Element {
	const textRef = useRef<HTMLSpanElement>(null);

	return (
		<div className="flex items-start gap-2">
			<Text
				size={isTitle ? 'md' : 'sm'}
				variant={isTitle ? 'base' : 'secondary'}
				className={cn(
					'min-w-0 flex-1 wrap-break-word',
					isTitle && 'font-medium',
				)}
			>
				<span ref={textRef}>{text}</span>
			</Text>
			<div className="flex shrink-0 items-center gap-1">
				<Text as="span" size="xs" variant="secondary" className="tabular-nums">
					<span aria-hidden="true">
						{searchListingLength(text.length, maxLength)}
					</span>
					<span className="sr-only">
						{searchListingLengthSpoken(text.length, maxLength)}
					</span>
				</Text>
				<CopyButton value={text} targetRef={textRef} label={copyLabel} />
			</div>
		</div>
	);
}

type SearchListingProps = {
	seo: ProductSeo;
};

export function SearchListing({ seo }: SearchListingProps): JSX.Element {
	return (
		<div className="flex flex-col gap-3">
			<H3>{COPY.searchListing}</H3>
			<div className="flex flex-col gap-1 rounded-lg border border-border p-4">
				<SearchListingLine
					text={seo.title}
					maxLength={PRODUCT_SEO_MAX_LENGTH.title}
					copyLabel={COPY.copySearchTitle}
					isTitle
				/>
				<SearchListingLine
					text={seo.description}
					maxLength={PRODUCT_SEO_MAX_LENGTH.description}
					copyLabel={COPY.copySearchDescription}
				/>
			</div>
		</div>
	);
}
