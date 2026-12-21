import { nounFor } from '@/shared/lib';

import { OVERVIEW_COPY as COPY } from '../config';

export function failedJobsNote(count: number): string {
	return count === 0 ? COPY.noFailedJobs : nounFor(count, COPY.failedJobsNote);
}
