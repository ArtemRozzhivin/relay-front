import type { ApiSuccessResponse } from '@/shared/types';

import type { DeadLetterFilter } from './dead-letter-filter';

type AtLeastOneOf<T> = {
	[K in keyof T]-?: Required<Pick<T, K>> & Partial<Omit<T, K>>;
}[keyof T];

export type RetryDeadLettersFilter = AtLeastOneOf<DeadLetterFilter>;

export type RetryDeadLettersRequest = RetryDeadLettersFilter & {
	limit?: number;
	dryRun?: boolean;
};

export type RetryDeadLettersResult = {
	redriven: number;
	remaining: number;
};

export type RetryDeadLettersResponse =
	ApiSuccessResponse<RetryDeadLettersResult>;
