import { JOB_DISPLAY_STATE_LABELS } from '@/entities/job';

import { API_ERROR_CODES, resolveErrorCopy } from '@/shared/config';

import type { CancelOutcome } from '../lib/cancel-outcome';

export const CANCEL_JOB_LABELS = {
	cancel: 'Cancel',
	stopping: JOB_DISPLAY_STATE_LABELS.stopping,
} as const;

export const CANCEL_OUTCOME_COPY: Record<CancelOutcome, string> = {
	cancelled: 'Job cancelled.',
	finished: resolveErrorCopy(API_ERROR_CODES.JOB_ALREADY_FINISHED),
	committed:
		'The charge has already gone through, so this job will finish instead of stopping.',
	finishing: "This step can't stop midway, so it will finish first.",
	stopping: 'Stopping at the next safe point.',
};
