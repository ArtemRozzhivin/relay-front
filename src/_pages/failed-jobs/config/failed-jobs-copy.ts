import { formatShownCount } from '@/shared/lib';

export const failedJobsShown = (count: number, hasMore: boolean): string =>
	formatShownCount(count, hasMore, { one: 'failed job', other: 'failed jobs' });

export const dateIncomplete = (label: string): string =>
	`“${label}” needs a full date and time.`;

export const FAILED_JOBS_COPY = {
	title: 'Failed jobs',
	description:
		'Jobs that ran out of attempts, grouped by why they failed. Retry them once the cause is fixed.',
	filters: 'Filters',
	type: 'Type',
	anyType: 'Any type',
	failedFrom: 'Failed from',
	failedBefore: 'Failed before',
	rangeInverted: '“Failed from” must be before “Failed before”.',
	reasons: 'Reasons',
	countsNote: 'Counts by reason; other filters not applied.',
	refreshCounts: 'Refresh counts',
	countsFailed: "Couldn't load the counts.",
	noFailedJobs: 'No failed jobs',
	noFailedJobsDescription:
		'Jobs that fail for good show up here, grouped by why they failed.',
	noFailedJobsForReason: 'No failed jobs for this reason',
	noFailedJobsForReasonDescription:
		'Jobs that fail for this reason show up here.',
	noMatchingFailedJobs: 'No failed jobs match these filters',
	noMatchingFailedJobsDescription:
		'Try another type or time, or clear the filters.',
} as const;
