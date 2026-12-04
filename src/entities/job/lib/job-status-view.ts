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

/** What a job's status badge shows. */
export type JobStatusView = {
	/** `unknown` only for a status this app doesn't know yet. */
	state: JobDisplayState | 'unknown';
	/** Always rendered: the tone's colour and icon only repeat it. */
	label: string;
	tone: BadgeTone;
	/** A second line: why it is retrying, or which attempt is running. */
	detail: string | null;
};

/**
 * Whether a status is final: `SUCCEEDED`, `DEAD_LETTERED` or `CANCELLED`.
 * `finishedAt` is set exactly then.
 */
export function isJobFinal(status: JobStatus): status is FinalJobStatus {
	return (FINAL_JOB_STATUSES as readonly JobStatus[]).includes(status);
}

/**
 * Whether the job shows **Stopping…**: a cancel was asked for and the job
 * isn't final yet. It stops at its next safe point, or, with none (a running
 * `ai.enrich`, a `CHARGE`, a one-step `MOCK`), finishes as Done
 * (`docs/relay/domain.md:131-141`).
 */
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

/**
 * The status badge of a job (X-BADGE-01; `docs/relay/domain.md:70-84`).
 *
 * Decided by `status`, never by whether `error` is set: a `CANCELLED` job may
 * still carry an old `ATTEMPT_FAILED` and is just Cancelled. There is no
 * retrying status: Retrying is `QUEUED` with an `ATTEMPT_FAILED` error, with
 * "Attempt {n} failed: {message}". The error stays while the next attempt
 * runs, so a `RUNNING` job with it adds "Attempt {attempts} of {maxAttempts}",
 * clamped. Any unfinished job with `cancelRequested` is Stopping… instead.
 *
 * @param job - The fields the badge reads; a job patched from a socket event
 *   will do.
 * @returns The label, tone and optional second line.
 */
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

	// A status added to the API after this build: show it as it is, not as a guess.
	return {
		state: 'unknown',
		label: String(job.status),
		tone: 'neutral',
		detail: null,
	};
}
