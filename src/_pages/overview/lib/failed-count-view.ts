import { formatCount, nounFor } from '@/shared/lib';

import { FAILED_COUNT_LIMIT, OVERVIEW_COPY as COPY } from '../config';

export type FailedCountView = {
	value: string;
	noun: string;
};

export function failedCountView(
	count: number,
	hasMore: boolean,
): FailedCountView {
	const shown = hasMore ? FAILED_COUNT_LIMIT : count;

	return {
		value: hasMore ? `${formatCount(shown)}+` : formatCount(shown),
		noun: nounFor(shown, COPY.failedJobNoun),
	};
}
