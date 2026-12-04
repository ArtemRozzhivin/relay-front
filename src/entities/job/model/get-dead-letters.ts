import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { DeadLetterFilter } from './dead-letter-filter';
import type { Job } from './job';

/** The `GET /jobs/dead-letters` query string. A request with no filter is fine here. */
export type GetDeadLettersParams = DeadLetterFilter & {
	/** 1–100, default 20. */
	limit?: number;
	/** The previous page's `nextCursor`. */
	cursor?: string;
};

/** Dead letters, **oldest dead first**, one page. */
export type GetDeadLettersResponse = ApiSuccessResponse<Page<Job>>;
