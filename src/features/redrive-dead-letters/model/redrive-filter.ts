import type { DeadLetterErrorCode, DeadLetterFilter } from '@/entities/job';

export type RedriveFilter = DeadLetterFilter & {
	errorCode: DeadLetterErrorCode;
};

export type FixedRedriveFilter = RedriveFilter & { deadLetteredTo: string };

export type RedriveOutcome = {
	errorCode: DeadLetterErrorCode;
	redriven: number;
	remaining: number;
};

// Over every field of the filter, so a field it gains doesn't compile until the key holds it.
type RedriveFilterKeyParts = {
	[Field in keyof RedriveFilter]-?: NonNullable<RedriveFilter[Field]> | null;
};

export function redriveFilterKey(filter: RedriveFilter): string {
	const parts: RedriveFilterKeyParts = {
		type: filter.type ?? null,
		errorCode: filter.errorCode,
		deadLetteredFrom: filter.deadLetteredFrom ?? null,
		deadLetteredTo: filter.deadLetteredTo ?? null,
	};
	return JSON.stringify(parts);
}
