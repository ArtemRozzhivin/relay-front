import type { BadgeTone } from '@/shared/ui';

import {
	JOB_DISPLAY_STATE_LABELS,
	JOB_DISPLAY_STATE_TONES,
	type JobDisplayState,
} from '../config/job-labels';
import type { Job, JobError } from '../model/job';
import {
	FINAL_JOB_STATUSES,
	type FinalJobStatus,
	type JobStatus,
} from '../model/job-status';
import { attemptsLabel } from './attempts-label';

export type JobStatusView = {
	state: JobDisplayState | 'unknown';
	label: string;
	tone: BadgeTone;
	detail: string | null;
};

export function isJobFinal(status: JobStatus): status is FinalJobStatus {
	return (FINAL_JOB_STATUSES as readonly JobStatus[]).includes(status);
}

export function isStopping(
	job: Pick<Job, 'status' | 'cancelRequested'>,
): boolean {
	return job.cancelRequested && !isJobFinal(job.status);
}

function view(
	state: JobDisplayState,
	detail: string | null = null,
): JobStatusView {
	return {
		state,
		label: JOB_DISPLAY_STATE_LABELS[state],
		tone: JOB_DISPLAY_STATE_TONES[state],
		detail,
	};
}

function failedAttemptLine(error: JobError, attempts: number): string {
	return `Attempt ${error.attempt ?? attempts} failed: ${error.message}`;
}

export function jobStatusView(
	job: Pick<
		Job,
		'status' | 'error' | 'cancelRequested' | 'attempts' | 'maxAttempts'
	>,
): JobStatusView {
	if (isStopping(job)) return view('stopping');

	switch (job.status) {
		case 'QUEUED':
			return job.error?.code === 'ATTEMPT_FAILED'
				? view('retrying', failedAttemptLine(job.error, job.attempts))
				: view('waiting');
		case 'RUNNING':
			return view(
				'running',
				job.error?.code === 'ATTEMPT_FAILED'
					? `Attempt ${attemptsLabel(job)}`
					: null,
			);
		case 'SUCCEEDED':
			return view('done');
		case 'DEAD_LETTERED':
			return view('failed');
		case 'CANCELLED':
			return view('cancelled');
	}

	// Reachable when the API adds a status after this build.
	return {
		state: 'unknown',
		label: String(job.status),
		tone: 'neutral',
		detail: null,
	};
}
