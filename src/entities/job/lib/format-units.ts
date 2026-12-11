import { formatCount } from '@/shared/lib';

export function formatMs(value: number): string {
	return `${formatCount(value)} ms`;
}

// A charge names no currency, so its amounts stay in cents.
export function formatCents(value: number): string {
	return `${formatCount(value)} cents`;
}
