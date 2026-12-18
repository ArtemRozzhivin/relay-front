import { PRODUCT_PRICE_MAX_CENTS } from '@/entities/product';

export type PriceRange = { min?: number; max?: number };

export type PriceInputError = 'format' | 'negative' | 'tooHigh';

export type PriceInput = {
	cents: number | undefined;
	error: PriceInputError | null;
};

// A comma too: a decimal keypad shows only the separator of the phone's own locale.
const AMOUNT = /^(\d*)(?:[.,](\d{0,2}))?$/;

const NEGATIVE = /^-\s*[\d.,]/;

export function parsePriceInput(text: string): PriceInput {
	const amount = text.trim();
	if (amount === '') return { cents: undefined, error: null };

	const match = AMOUNT.exec(amount);
	if (match === null || !/\d/.test(amount)) {
		return {
			cents: undefined,
			error: NEGATIVE.test(amount) ? 'negative' : 'format',
		};
	}

	const [, units, decimals = ''] = match;
	const cents = Number(units || '0') * 100 + Number(decimals.padEnd(2, '0'));
	return cents > PRODUCT_PRICE_MAX_CENTS
		? { cents: undefined, error: 'tooHigh' }
		: { cents, error: null };
}

export function priceInputOf(cents: number | undefined): string {
	if (cents === undefined) return '';
	const units = Math.floor(cents / 100);
	const rest = cents % 100;
	return rest === 0
		? String(units)
		: `${units}.${String(rest).padStart(2, '0')}`;
}

export function isInvertedPriceRange({ min, max }: PriceRange): boolean {
	return min !== undefined && max !== undefined && min > max;
}

export function isSamePriceRange(a: PriceRange, b: PriceRange): boolean {
	return a.min === b.min && a.max === b.max;
}
