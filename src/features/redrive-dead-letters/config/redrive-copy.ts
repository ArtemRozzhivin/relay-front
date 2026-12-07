const COUNT_FORMAT = new Intl.NumberFormat('en-US');

const count = (value: number): string => COUNT_FORMAT.format(value);

const failedJobs = (value: number): string =>
	`${count(value)} failed ${value === 1 ? 'job' : 'jobs'}`;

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
	`Retried ${count(redriven)} so far`;

export const stoppedMessage = (redriven: number): string =>
	`Stopped. Retried ${count(redriven)} so far.`;

export const doneMessage = (redriven: number): string =>
	`Retried ${failedJobs(redriven)}.`;

export const capsFullMessage = (remaining: number): string =>
	`${count(remaining)} more can be retried once running jobs finish.`;
