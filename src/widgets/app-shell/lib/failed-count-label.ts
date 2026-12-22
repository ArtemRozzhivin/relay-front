import { formatCount } from '@/shared/lib';

export function failedCountLabel(total: number | undefined): string | null {
	return total === undefined || total === 0 ? null : formatCount(total);
}
