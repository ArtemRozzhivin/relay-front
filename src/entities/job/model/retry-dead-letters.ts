import type { ApiSuccessResponse } from '@/shared/types';

import type { DeadLetterFilter } from './dead-letter-filter';

// The API refuses a re-drive with no filter at all, dry runs included: an
// empty body is what a client bug sends (`relay-api/src/jobs/jobs.schema.ts:201-211`).
type AtLeastOneOf<T> = {
	[K in keyof T]-?: Required<Pick<T, K>> & Partial<Omit<T, K>>;
}[keyof T];

/** A dead-letter filter naming at least one of its four keys. */
export type RetryDeadLettersFilter = AtLeastOneOf<DeadLetterFilter>;

/**
 * The `POST /jobs/retry` JSON body. `limit` and `dryRun` are a JSON number and
 * boolean, not strings. Every job re-driven this way resumes.
 */
export type RetryDeadLettersRequest = RetryDeadLettersFilter & {
	/** 1–1000, default 500. */
	limit?: number;
	/** Default false. A dry run changes nothing: `redriven: 0`, `remaining` = how many match. */
	dryRun?: boolean;
};

/**
 * `remaining > 0` with `redriven: 0` means the account's caps are full: stop
 * looping (`docs/relay/api.md` §3).
 */
export type RetryDeadLettersResult = {
	redriven: number;
	remaining: number;
};

/** `202`. Rate limit: 10 a minute. */
export type RetryDeadLettersResponse =
	ApiSuccessResponse<RetryDeadLettersResult>;
