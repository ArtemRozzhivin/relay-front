import type { DeadLetterErrorCode, JobType } from '@/entities/job';

export type RedriveFilter = {
	type?: JobType;
	errorCode: DeadLetterErrorCode;
	deadLetteredFrom?: string;
	deadLetteredTo?: string;
};

export type FixedRedriveFilter = RedriveFilter & { deadLetteredTo: string };

export type RedriveOutcome = {
	errorCode: DeadLetterErrorCode;
	redriven: number;
	remaining: number;
};
