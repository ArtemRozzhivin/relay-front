import { formatCappedCount } from '@/shared/lib';

export function failedCountLabel(
	count: number,
	hasMore: boolean,
): string | null {
	return count === 0 ? null : formatCappedCount(count, hasMore);
}
