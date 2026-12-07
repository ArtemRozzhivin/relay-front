export type RetryMode = 'resume' | 'start';

export const RETRY_JOB_LABELS = {
	back: 'Back',
} as const;

export const RETRY_MODE_COPY: Record<
	RetryMode,
	{
		action: string;
		pending: string;
		confirmTitle: string;
		confirm: string;
		queued: string;
	}
> = {
	resume: {
		action: 'Retry',
		pending: 'Retrying…',
		confirmTitle: 'Retry this job?',
		confirm: 'Retry anyway',
		queued: 'Queued to run again.',
	},
	start: {
		action: 'Start over',
		pending: 'Starting over…',
		confirmTitle: 'Start this import over?',
		confirm: 'Start over anyway',
		queued: 'Queued to start over from the first row.',
	},
};

export const FINISHED_PIPELINE_BATCH_NOTE =
	"If its pipeline has already finished, the products update but the pipeline's status and summary stay as they are.";
