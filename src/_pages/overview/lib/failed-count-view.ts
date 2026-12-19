import { formatCount, nounFor } from '@/shared/lib';

import { COUNT_LIMIT, OVERVIEW_COPY as COPY } from '../config';

export function cappedCount(count: number, hasMore: boolean): string {
	return hasMore ? `${formatCount(COUNT_LIMIT)}+` : formatCount(count);
}

export type FailedCountView = {
	value: string;
	noun: string;
	pronoun: string;
};

export function failedCountView(
	count: number,
	hasMore: boolean,
): FailedCountView {
	const shown = hasMore ? COUNT_LIMIT : count;

	return {
		value: cappedCount(count, hasMore),
		noun: nounFor(shown, COPY.failedJobNoun),
		pronoun: nounFor(shown, COPY.failedJobPronoun),
	};
}
