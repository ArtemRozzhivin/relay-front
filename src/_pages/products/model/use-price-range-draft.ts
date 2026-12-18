'use client';

import { useState } from 'react';

import { useDebouncedCallback } from '@/shared/lib/hooks';

import { PRODUCTS_PRICE_DELAY_MS } from '../config';
import {
	isInvertedPriceRange,
	isSamePriceRange,
	parsePriceInput,
	type PriceInputError,
	priceInputOf,
	type PriceRange,
} from '../lib';

export type PriceEdge = keyof PriceRange;

type PriceTexts = Record<PriceEdge, string>;

type PriceInputDraft = { value: string; error: PriceInputError | null };

const textsOf = (range: PriceRange): PriceTexts => ({
	min: priceInputOf(range.min),
	max: priceInputOf(range.max),
});

export interface UsePriceRangeDraftReturn {
	inputs: Record<PriceEdge, PriceInputDraft>;
	isInverted: boolean;
	isBlank: boolean;
	change: (edge: PriceEdge, text: string) => void;
	commit: () => void;
	reset: () => void;
}

export function usePriceRangeDraft(
	applied: PriceRange,
	apply: (range: PriceRange) => void,
): UsePriceRangeDraftReturn {
	const [texts, setTexts] = useState<PriceTexts>(() => textsOf(applied));
	// The range these inputs last wrote: only an address changed elsewhere rewrites what is typed.
	const [written, setWritten] = useState<PriceRange>(applied);

	if (!isSamePriceRange(applied, written)) {
		setWritten(applied);
		setTexts(textsOf(applied));
	}

	const delayedApply = useDebouncedCallback(
		(range: PriceRange, typedOver: PriceRange) => {
			// The address changed elsewhere meanwhile and rewrote the inputs: the prices typed went with it.
			if (!isSamePriceRange(typedOver, written)) return;
			setWritten(range);
			apply(range);
		},
		PRODUCTS_PRICE_DELAY_MS,
	);

	const min = parsePriceInput(texts.min);
	const max = parsePriceInput(texts.max);
	const isInverted = isInvertedPriceRange({ min: min.cents, max: max.cents });

	return {
		inputs: {
			min: { value: texts.min, error: min.error },
			max: { value: texts.max, error: max.error },
		},
		isInverted,
		isBlank: texts.min.trim() === '' && texts.max.trim() === '',
		change: (edge, text) => {
			const next = { ...texts, [edge]: text };
			setTexts(next);
			const range = {
				min: parsePriceInput(next.min),
				max: parsePriceInput(next.max),
			};
			const sent = { min: range.min.cents, max: range.max.cents };
			// A price that can't be sent stays on screen with its error; the list keeps the last valid range.
			if (
				range.min.error !== null ||
				range.max.error !== null ||
				isInvertedPriceRange(sent)
			) {
				delayedApply.cancel();
			} else {
				delayedApply.run(sent, written);
			}
		},
		commit: delayedApply.flush,
		reset: () => {
			delayedApply.cancel();
			setTexts(textsOf({}));
		},
	};
}
