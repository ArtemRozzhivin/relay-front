import { API_MAX_PAGE_LIMIT } from '@/shared/config';
import { formatUtcDate } from '@/shared/lib';

export const RECENT_ACTIVITY_LIMIT = 20;

// The largest page: one request tells a count up to it apart from "more".
export const FAILED_COUNT_LIMIT = API_MAX_PAGE_LIMIT;

export const OVERVIEW_COPY = {
	title: 'Overview',
	description:
		'What is moving through your catalogue right now, and what needs a look.',
	currentPipeline: 'Current pipeline',
	viewPipeline: 'View pipeline',
	created: 'Created',
	loadingPipeline: 'Loading the current pipeline…',
	noPipeline: 'No pipeline yet',
	noPipelineDescription:
		'Start an import with “Import and enrich” and follow its stages here.',
	startImport: 'Start an import',
	failedJobs: 'Failed jobs',
	viewFailedJobs: 'View failed jobs',
	loadingFailedJobs: 'Loading failed jobs…',
	failedJobNoun: { one: 'failed job', other: 'failed jobs' },
	failedJobsNote: 'Jobs that failed for good. Retry them from Failed jobs.',
	noFailedJobs: 'No failed jobs',
	noFailedJobsDescription: 'Jobs that fail for good show up here.',
	recentActivity: 'Recent activity',
	viewAllJobs: 'View all jobs',
	noActivity: 'No jobs yet',
	noActivityDescription: 'Your newest jobs show up here as they run.',
	quickActions: 'Quick actions',
	newImport: 'New import',
	products: 'Products',
	plan: 'Plan',
	viewBilling: 'View billing',
	aiProducts: 'AI products this month',
} as const;

export const aiResetsOn = (iso: string): string =>
	`Resets on ${formatUtcDate(iso)}`;
