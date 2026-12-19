import { API_MAX_PAGE_LIMIT } from '@/shared/config';
import { formatUtcDate } from '@/shared/lib';

export const RECENT_ACTIVITY_LIMIT = 20;

// The largest page: one request tells a count up to it apart from "more".
export const COUNT_LIMIT = API_MAX_PAGE_LIMIT;

// Past this, a finished pipeline is history: the page invites a new import instead of drawing it.
export const RECENT_PIPELINE_MS = 7 * 24 * 60 * 60 * 1000;

export const OVERVIEW_COPY = {
	title: 'Overview',
	description:
		'What is moving through your catalogue right now, and what needs a look.',
	newImport: 'New import',
	figures: 'At a glance',
	loadingFigures: 'Loading figures…',
	figuresFailed: 'Couldn’t load every figure.',
	notAvailable: 'Not available',
	products: 'Products in the store',
	aiProducts: 'AI products this month',
	running: 'Jobs running now',
	failedJobs: 'Failed jobs',
	failedJobNoun: { one: 'failed job', other: 'failed jobs' },
	failedJobPronoun: { one: 'it', other: 'them' },
	reviewFailedJobs: 'Review failed jobs',
	latestPipeline: 'Latest pipeline',
	viewPipeline: 'View pipeline',
	started: 'Started',
	loadingPipeline: 'Loading the latest pipeline…',
	noPipeline:
		'No pipeline yet. Import a catalogue with “Import and enrich” and follow its stages here.',
	nothingRunning: 'Nothing is running. The last pipeline finished',
	startImport: 'Start an import',
	imported: 'Products imported',
	invalid: 'Invalid rows',
	enriched: 'Products enriched',
	images: 'Images processed',
	recentActivity: 'Recent activity',
	viewAllJobs: 'View all jobs',
	noActivity: 'No jobs yet',
	noActivityDescription: 'Your newest jobs show up here as they run.',
} as const;

export const ofLimit = (limit: string): string => `of ${limit}`;

export const planNote = (plan: string): string => `${plan} plan`;

export const aiResetsOn = (iso: string): string =>
	`Resets on ${formatUtcDate(iso)}`;

export const failedCallout = (
	count: string,
	noun: string,
	pronoun: string,
): string => `${count} ${noun} won’t run again until you retry ${pronoun}.`;
