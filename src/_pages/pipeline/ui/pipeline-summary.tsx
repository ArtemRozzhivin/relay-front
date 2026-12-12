'use client';

import { type JSX, type ReactNode, useId } from 'react';

import { JOB_RESULT_LABELS, JOB_TYPE_LABELS } from '@/entities/job';
import type {
	Pipeline,
	PipelineEnrichSummary,
	PipelineImagesSummary,
	PipelineImportSummary,
	PipelineSummary as PipelineSummaryData,
} from '@/entities/pipeline';

import { formatCount, formatMoney } from '@/shared/lib';
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
	type Fact,
	FactList,
	H2,
	H3,
	Text,
} from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';
import { usePipelineAiCost } from '../model';

// The fake model's nominal costs are fractions of a cent.
const COST_FRACTION_DIGITS = 4;

// A card is a third of the row, so its facts stay two abreast at every width.
const CARD_FACTS_CLASS_NAME = 'sm:grid-cols-2 lg:grid-cols-2';

type SummaryCardProps = {
	title: string;
	children: ReactNode;
};

function SummaryCard({ title, children }: SummaryCardProps): JSX.Element {
	return (
		<Card size="sm" className="h-full">
			<CardHeader>
				<CardTitle>
					<H3>{title}</H3>
				</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">{children}</CardContent>
		</Card>
	);
}

function importFacts(summary: PipelineImportSummary): Fact[] {
	return [
		{
			key: 'rows',
			label: JOB_RESULT_LABELS.rows,
			value: formatCount(summary.rows),
		},
		{
			key: 'imported',
			label: JOB_RESULT_LABELS.imported,
			value: formatCount(summary.imported),
		},
		{
			key: 'invalid',
			label: JOB_RESULT_LABELS.invalid,
			value: formatCount(summary.invalid),
		},
	];
}

function imagesFacts(summary: PipelineImagesSummary): Fact[] {
	return [
		{
			key: 'batches',
			label: COPY.batches,
			value: formatCount(summary.batches),
		},
		{
			key: 'failedBatches',
			label: COPY.failedBatchCount,
			value: formatCount(summary.failedBatches),
		},
		{
			key: 'processed',
			label: COPY.processed,
			value: formatCount(summary.processed),
		},
		{
			key: 'failed',
			label: COPY.productsFailed,
			value: formatCount(summary.failed),
		},
	];
}

function enrichFacts(
	summary: PipelineEnrichSummary,
	costUsd: number | null,
): Fact[] {
	const facts: Fact[] = [
		{
			key: 'batches',
			label: COPY.batches,
			value: formatCount(summary.batches),
		},
		{
			key: 'failedBatches',
			label: COPY.failedBatchCount,
			value: formatCount(summary.failedBatches),
		},
		{
			key: 'enriched',
			label: COPY.enriched,
			value: formatCount(summary.enriched),
		},
		{
			key: 'failed',
			label: COPY.productsFailed,
			value: formatCount(summary.failed),
		},
	];

	if (costUsd !== null && costUsd > 0) {
		facts.push({
			key: 'aiCost',
			label: COPY.aiCost,
			value: formatMoney(costUsd, 'USD', {
				maximumFractionDigits: COST_FRACTION_DIGITS,
			}),
		});
	}

	return facts;
}

type AiCost = ReturnType<typeof usePipelineAiCost>;

function aiCostNote({ complete, isScanning, error }: AiCost): string | null {
	if (complete || isScanning) return null;
	return error === null ? COPY.aiCostUnavailable : COPY.aiCostFailed;
}

type EnrichFactsProps = {
	enrich: PipelineEnrichSummary;
	cost?: AiCost;
};

function EnrichFacts({ enrich, cost }: EnrichFactsProps): JSX.Element {
	const costUsd = cost?.complete ? cost.costUsd : null;
	const note = cost ? aiCostNote(cost) : null;

	return (
		<>
			<FactList
				facts={enrichFacts(enrich, costUsd)}
				className={CARD_FACTS_CLASS_NAME}
			/>
			{note === null ? null : <Text variant="secondary">{note}</Text>}
		</>
	);
}

function EnrichFactsWithCost({
	pipeline,
	enrich,
}: {
	pipeline: Pipeline;
	enrich: PipelineEnrichSummary;
}): JSX.Element {
	const cost = usePipelineAiCost(pipeline);

	return <EnrichFacts enrich={enrich} cost={cost} />;
}

type PipelineSummaryProps = {
	pipeline: Pipeline;
	summary: PipelineSummaryData;
};

export function PipelineSummary({
	pipeline,
	summary,
}: PipelineSummaryProps): JSX.Element {
	const headingId = useId();
	// Without AI batches there is no cost to add up, so the scan isn't sent.
	const hadAiBatches = pipeline.jobs['ai.enrich'] !== undefined;

	return (
		<section aria-labelledby={headingId} className="flex flex-col gap-4">
			<div className="flex flex-col gap-1">
				<H2 id={headingId}>{COPY.summary}</H2>
				<Text variant="secondary">{COPY.summaryNote}</Text>
			</div>
			<div className="grid gap-4 md:grid-cols-3">
				<SummaryCard title={JOB_TYPE_LABELS['import.csv']}>
					{summary.import === null ? (
						<Text>{COPY.summaryImportMissing}</Text>
					) : (
						<FactList
							facts={importFacts(summary.import)}
							className={CARD_FACTS_CLASS_NAME}
						/>
					)}
				</SummaryCard>
				<SummaryCard title={JOB_TYPE_LABELS['ai.enrich']}>
					{hadAiBatches ? (
						<EnrichFactsWithCost pipeline={pipeline} enrich={summary.enrich} />
					) : (
						<EnrichFacts enrich={summary.enrich} />
					)}
				</SummaryCard>
				<SummaryCard title={JOB_TYPE_LABELS['image.process']}>
					<FactList
						facts={imagesFacts(summary.images)}
						className={CARD_FACTS_CLASS_NAME}
					/>
				</SummaryCard>
			</div>
		</section>
	);
}
