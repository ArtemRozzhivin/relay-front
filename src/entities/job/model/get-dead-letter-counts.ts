import type { ApiSuccessResponse } from '@/shared/types';

import type { DeadLetterFilter } from './dead-letter-filter';
import type { DeadLetterErrorCode } from './job-error-code';

export type DeadLetterCountsFilter = Omit<DeadLetterFilter, 'errorCode'>;

export type DeadLetterCounts = {
	total: number;
	byErrorCode: Record<DeadLetterErrorCode, number>;
	settledBefore: string;
};

export type GetDeadLetterCountsResponse = ApiSuccessResponse<DeadLetterCounts>;

// Relay refuses errorCode here (the answer is split by it), and a caller's filter may still hold one.
export function deadLetterCountsFilter({
	type,
	deadLetteredFrom,
	deadLetteredTo,
}: DeadLetterCountsFilter): DeadLetterCountsFilter {
	return { type, deadLetteredFrom, deadLetteredTo };
}
