import { formatCount } from '@/shared/lib';

import { JOB_RESULT_LABELS } from '../config/job-labels';
import type { InvalidRowSample, Job } from '../model/job';
import { formatCents, formatMs } from './format-units';

export type ResultFact = {
	key: keyof typeof JOB_RESULT_LABELS;
	label: string;
	value: string;
	kind: 'count' | 'code' | 'text';
	tone: 'default' | 'problem';
};

export type ResultSummary = {
	facts: ResultFact[];
	invalidSamples: InvalidRowSample[];
	notFound: string[];
	deduplicated: boolean;
	pipelineId: string | null;
};

const MAX_INVALID_SAMPLES = 10;

function fact(
	key: keyof typeof JOB_RESULT_LABELS,
	value: string,
	kind: ResultFact['kind'] = 'text',
): ResultFact {
	return { key, label: JOB_RESULT_LABELS[key], value, kind, tone: 'default' };
}

function count(key: keyof typeof JOB_RESULT_LABELS, value: number): ResultFact {
	return fact(key, formatCount(value), 'count');
}

function problemCount(
	key: keyof typeof JOB_RESULT_LABELS,
	value: number,
): ResultFact {
	return { ...count(key, value), tone: value > 0 ? 'problem' : 'default' };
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
					problemCount('invalid', invalid),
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
					problemCount('failed', r.failed),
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
					problemCount('failed', r.failed),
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
				facts: [fact('sleptMs', formatMs(job.result.sleptMs))],
			};
		case 'CHARGE':
			return {
				...EMPTY,
				facts: [
					fact('charged', formatCents(job.result.charged)),
					fact('reference', job.result.reference, 'code'),
				],
				deduplicated: job.result.deduplicated === true,
			};
	}

	return null;
}
