import { formatCount } from '@/shared/lib';

export function failedCountLabel(
	count: number,
	hasMore: boolean,
): string | null {
	if (count === 0) return null;
	return hasMore ? `${formatCount(count)}+` : formatCount(count);
}
