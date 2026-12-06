import type { DeadLetterErrorCode } from './job-error-code';
import type { JobType } from './job-type';

export type DeadLetterFilter = {
	type?: JobType;
	errorCode?: DeadLetterErrorCode;
	deadLetteredFrom?: string;
	deadLetteredTo?: string;
};
