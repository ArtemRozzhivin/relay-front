'use client';

import { type JSX, type ReactNode, useId } from 'react';

import { formatCount } from '@/entities/job';
import type {
	Pipeline,
	PipelineEnrichSummary,
	PipelineSummary as PipelineSummaryData,
} from '@/entities/pipeline';

import { formatMoney } from '@/shared/lib';
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
	H2,
	H3,
	Text,
} from '@/shared/ui';

import { BATCH_GROUP_TITLES, PIPELINE_PAGE_COPY as COPY } from '../config';
import { usePipelineAiCost } from '../model';
import { Fact } from './fact';

// The fake model's nominal costs are fractions of a cent.
const COST_FRACTION_DIGITS = 4;

const FACTS_CLASS_NAME = 'grid grid-cols-2 gap-x-6 gap-y-3';

type SummaryCardProps = {
	title: string;
	children: ReactNode;
};

function SummaryCard({ title, children }: SummaryCardProps): JSX.Element {
	return (
		<Card size="sm" className="h-full">
			<CardHeader>
				<CardTitle>
					<H3 className="text-base">{title}</H3>
				</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">{children}</CardContent>
		</Card>
	);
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
			<dl className={FACTS_CLASS_NAME}>
				<Fact label={COPY.batches}>{formatCount(enrich.batches)}</Fact>
				<Fact label={COPY.failedBatchCount}>
					{formatCount(enrich.failedBatches)}
				</Fact>
				<Fact label={COPY.enriched}>{formatCount(enrich.enriched)}</Fact>
				<Fact label={COPY.productsFailed}>{formatCount(enrich.failed)}</Fact>
				{costUsd !== null && costUsd > 0 ? (
					<Fact label={COPY.aiCost}>
						{formatMoney(costUsd, 'USD', {
							maximumFractionDigits: COST_FRACTION_DIGITS,
						})}
					</Fact>
				) : null}
			</dl>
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
				<H2 id={headingId} className="text-xl">
					{COPY.summary}
				</H2>
				<Text variant="secondary">{COPY.summaryNote}</Text>
			</div>
			<div className="grid gap-4 md:grid-cols-3">
				<SummaryCard title={COPY.importJob}>
					{summary.import === null ? (
						<Text>{COPY.summaryImportMissing}</Text>
					) : (
						<dl className={FACTS_CLASS_NAME}>
							<Fact label={COPY.rows}>{formatCount(summary.import.rows)}</Fact>
							<Fact label={COPY.imported}>
								{formatCount(summary.import.imported)}
							</Fact>
							<Fact label={COPY.invalid}>
								{formatCount(summary.import.invalid)}
							</Fact>
						</dl>
					)}
				</SummaryCard>
				<SummaryCard title={BATCH_GROUP_TITLES['ai.enrich']}>
					{hadAiBatches ? (
						<EnrichFactsWithCost pipeline={pipeline} enrich={summary.enrich} />
					) : (
						<EnrichFacts enrich={summary.enrich} />
					)}
				</SummaryCard>
				<SummaryCard title={BATCH_GROUP_TITLES['image.process']}>
					<dl className={FACTS_CLASS_NAME}>
						<Fact label={COPY.batches}>
							{formatCount(summary.images.batches)}
						</Fact>
						<Fact label={COPY.failedBatchCount}>
							{formatCount(summary.images.failedBatches)}
						</Fact>
						<Fact label={COPY.processed}>
							{formatCount(summary.images.processed)}
						</Fact>
						<Fact label={COPY.productsFailed}>
							{formatCount(summary.images.failed)}
						</Fact>
					</dl>
				</SummaryCard>
			</div>
		</section>
	);
}
