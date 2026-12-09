const COUNT_FORMAT = new Intl.NumberFormat('en-US');

export const formatCount = (value: number): string =>
	COUNT_FORMAT.format(value);

export function failedJobsShown(count: number, hasMore: boolean): string {
	if (count === 0) return 'No failed jobs to show.';
	const jobs = `${formatCount(count)} failed ${count === 1 ? 'job' : 'jobs'} shown`;
	return hasMore ? `${jobs}, more to load.` : `${jobs}.`;
}

export const dateIncomplete = (label: string): string =>
	`“${label}” needs a full date and time.`;

export const FAILED_JOBS_COPY = {
	title: 'Failed jobs',
	filters: 'Filters',
	type: 'Type',
	anyType: 'Any type',
	failedFrom: 'Failed from',
	failedBefore: 'Failed before',
	rangeInverted: '“Failed from” must be before “Failed before”.',
	clearFilters: 'Clear filters',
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
	importRetryWarning:
		"If this import's pipeline failed, retrying saves the products but starts no batches.",
	startNewImport: 'Start a new import',
	startNewImportSuffix: ' instead.',
} as const;
