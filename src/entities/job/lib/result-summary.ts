import { JOB_RESULT_LABELS } from '../config/job-labels';
import type { InvalidRowSample, Job } from '../model/job';
import { formatCount } from './format-count';

/** One labelled value of a result, ready to show. */
export type ResultFact = {
	key: keyof typeof JOB_RESULT_LABELS;
	label: string;
	value: string;
};

/** A succeeded job's result, by type (JOB-02). */
export type ResultSummary = {
	/** The counts and values, in display order. */
	facts: ResultFact[];
	/** `import.csv`: the first bad rows (`line` counts the header as 1), at most 10. */
	invalidSamples: InvalidRowSample[];
	/** `ai.enrich`, `image.process`: requested skus the account doesn't hold. */
	notFound: string[];
	/** `CHARGE`: a crashed worker's retry found the payment already made, the exactly-once proof. */
	deduplicated: boolean;
	/** `pipeline.finalize`: nothing of its own; its summary is on this pipeline's page. */
	pipelineId: string | null;
};

const MAX_INVALID_SAMPLES = 10;

function fact(key: keyof typeof JOB_RESULT_LABELS, value: string): ResultFact {
	return { key, label: JOB_RESULT_LABELS[key], value };
}

function count(key: keyof typeof JOB_RESULT_LABELS, value: number): ResultFact {
	return fact(key, formatCount(value));
}

const EMPTY: ResultSummary = {
	facts: [],
	invalidSamples: [],
	notFound: [],
	deduplicated: false,
	pipelineId: null,
};

/**
 * What a succeeded job did, with every result field of `docs/relay/api.md` §3
 * (DC13): superseded, already done and skus not found included for AI and image
 * batches. Per-item problems (bad rows, broken images) are numbers here, not a
 * failure (`docs/relay/domain.md:74`).
 *
 * @param job - Any job.
 * @returns The summary, or `null` unless the job `SUCCEEDED` with a result.
 */
export function resultSummary(job: Job): ResultSummary | null {
	if (job.status !== 'SUCCEEDED' || job.result === null) return null;

	switch (job.type) {
		case 'import.csv': {
			const { rows, imported, invalid, invalidSamples } = job.result;
			return {
				...EMPTY,
				facts: [
					count('rows', rows),
					count('imported', imported),
					count('invalid', invalid),
				],
				invalidSamples: invalidSamples.slice(0, MAX_INVALID_SAMPLES),
			};
		}
		case 'ai.enrich': {
			const r = job.result;
			return {
				...EMPTY,
				facts: [
					count('requested', r.requested),
					count('enriched', r.enriched),
					count('failed', r.failed),
					count('superseded', r.superseded),
					count('alreadyReady', r.alreadyReady),
				],
				notFound: r.notFound,
			};
		}
		case 'image.process': {
			const r = job.result;
			return {
				...EMPTY,
				facts: [
					count('requested', r.requested),
					count('processed', r.processed),
					count('failed', r.failed),
					count('superseded', r.superseded),
					count('alreadyReady', r.alreadyReady),
					count('withoutImage', r.withoutImage),
				],
				notFound: r.notFound,
			};
		}
		case 'pipeline.finalize':
			return { ...EMPTY, pipelineId: job.result.pipelineId };
		case 'MOCK':
			return {
				...EMPTY,
				facts: [fact('sleptMs', `${formatCount(job.result.sleptMs)} ms`)],
			};
		case 'CHARGE':
			// The payload names no currency, so the amount stays in cents.
			return {
				...EMPTY,
				facts: [
					fact('charged', `${formatCount(job.result.charged)} cents`),
					fact('reference', job.result.reference),
				],
				deduplicated: job.result.deduplicated === true,
			};
	}

	return null;
}
