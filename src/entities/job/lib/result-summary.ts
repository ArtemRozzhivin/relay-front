import { JOB_RESULT_LABELS } from '../config/job-labels';
import type { InvalidRowSample, Job } from '../model/job';
import { formatCount } from './format-count';

export type ResultFact = {
	key: keyof typeof JOB_RESULT_LABELS;
	label: string;
	value: string;
};

export type ResultSummary = {
	facts: ResultFact[];
	invalidSamples: InvalidRowSample[];
	notFound: string[];
	deduplicated: boolean;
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
