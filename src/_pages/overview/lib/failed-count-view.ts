import { formatCount } from '@/entities/job';

import { FAILED_COUNT_LIMIT } from '../config';

export type FailedCountView = {
	value: string;
	noun: string;
};

export function failedCountView(
	count: number,
	hasMore: boolean,
): FailedCountView {
	if (hasMore) {
		return {
			value: `${formatCount(FAILED_COUNT_LIMIT)}+`,
			noun: 'failed jobs',
		};
	}

	return {
		value: formatCount(count),
		noun: count === 1 ? 'failed job' : 'failed jobs',
	};
}
