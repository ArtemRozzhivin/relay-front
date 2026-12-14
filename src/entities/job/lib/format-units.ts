import { formatCount, formatMoney } from '@/shared/lib';

export function formatMs(value: number): string {
	return `${formatCount(value)} ms`;
}

// A charge names no currency, so its amounts stay in cents.
export function formatCents(value: number): string {
	return `${formatCount(value)} cents`;
}

// The fake model's nominal costs are fractions of a cent.
const AI_COST_FRACTION_DIGITS = 4;

export function formatAiCost(usd: number): string {
	return formatMoney(usd, 'USD', {
		maximumFractionDigits: AI_COST_FRACTION_DIGITS,
	});
}
