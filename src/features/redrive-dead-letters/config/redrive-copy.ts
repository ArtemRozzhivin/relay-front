import { formatCount } from '@/shared/lib';

const failedJobs = (value: number): string =>
	`${formatCount(value)} failed ${value === 1 ? 'job' : 'jobs'}`;

export const REDRIVE_COPY = {
	retryAll: 'Retry all',
	checking: 'Checking…',
	retrying: 'Retrying…',
	resume: 'Resume',
	back: 'Back',
	startRetrying: 'Start retrying',
	confirmBody:
		"Each job resumes where it stopped. Jobs that fail from now on aren't included, and retried pipeline batches count against your limits, so some may have to wait for running jobs to finish.",
	nothingToRetry: 'No failed jobs match these filters.',
} as const;

export const confirmTitle = (remaining: number): string =>
	`Retry ${failedJobs(remaining)}?`;

export const progressMessage = (redriven: number): string =>
	`Retried ${formatCount(redriven)} so far`;

export const stoppedMessage = (redriven: number): string =>
	`Stopped. Retried ${formatCount(redriven)} so far.`;

export const doneMessage = (redriven: number): string =>
	`Retried ${failedJobs(redriven)}.`;

export const capsFullMessage = (remaining: number): string =>
	`${formatCount(remaining)} more can be retried once running jobs finish.`;
