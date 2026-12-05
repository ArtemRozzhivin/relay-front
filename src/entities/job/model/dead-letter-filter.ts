import type { DeadLetterErrorCode } from './job-error-code';
import type { JobType } from './job-type';

/**
 * What finds a dead letter, read the same way by the list (`GET
 * /jobs/dead-letters`) and the bulk re-drive (`POST /jobs/retry`), so the list
 * shows what a re-drive with the same filter works through
 * (`relay-api/src/jobs/jobs.schema.ts:149-159`).
 */
export type DeadLetterFilter = {
	type?: JobType;
	errorCode?: DeadLetterErrorCode;
	/**
	 * ISO instants **with an offset** (`Z` or `+02:00`); the window is
	 * `[from, to)` on `finishedAt`, and `from` must be before `to`. Encode `+`
	 * as `%2B` in a query string.
	 */
	deadLetteredFrom?: string;
	deadLetteredTo?: string;
};
