import type { Pipeline } from '@/entities/pipeline';

import { formatCount } from '@/shared/lib';

import { OVERVIEW_COPY as COPY, RECENT_PIPELINE_MS } from '../config';

export function isPipelineCurrent(pipeline: Pipeline, now: number): boolean {
	if (pipeline.status === 'RUNNING') return true;

	const last = Date.parse(pipeline.finishedAt ?? pipeline.createdAt);
	return Number.isNaN(last) || now - last < RECENT_PIPELINE_MS;
}

export type PipelineFact = { key: string; label: string; value: string };

export function pipelineFacts({ summary }: Pipeline): PipelineFact[] {
	if (summary?.import == null) return [];

	return [
		{
			key: 'imported',
			label: COPY.imported,
			value: formatCount(summary.import.imported),
		},
		{
			key: 'invalid',
			label: COPY.invalid,
			value: formatCount(summary.import.invalid),
		},
		{
			key: 'enriched',
			label: COPY.enriched,
			value: formatCount(summary.enrich.enriched),
		},
		{
			key: 'images',
			label: COPY.images,
			value: formatCount(summary.images.processed),
		},
	];
}
