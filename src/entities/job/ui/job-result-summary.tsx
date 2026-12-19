import type { JSX } from 'react';

import { ROUTING_PATH } from '@/shared/config';
import { cn } from '@/shared/lib';
import {
	FactList,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Text,
	TextLink,
} from '@/shared/ui';

import { JOB_RESULT_COPY } from '../config/job-labels';
import { type ResultFact, resultSummary } from '../lib';
import type { InvalidRowSample, Job } from '../model/job';
import { SkuList } from './sku-list';

type JobResultSummaryProps = {
	job: Job;
	collapseSamples?: boolean;
	factsAs?: 'list' | 'figures';
	className?: string;
};

const PROBLEM_FACTS: ReadonlySet<ResultFact['key']> = new Set([
	'failed',
	'invalid',
]);

function ResultFigures({
	facts,
}: {
	facts: readonly ResultFact[];
}): JSX.Element | null {
	if (facts.length === 0) return null;
	return (
		<dl className="flex flex-wrap gap-x-10 gap-y-4">
			{facts.map(({ key, label, value }) => (
				<div key={key} className="flex min-w-0 flex-col gap-0.5">
					<dt>
						<Text as="span" size="xs" variant="secondary">
							{label}
						</Text>
					</dt>
					<dd>
						{key === 'reference' ? (
							<Text as="span" className="font-mono break-all">
								{value}
							</Text>
						) : (
							<Text
								as="span"
								size="xl"
								className={cn(
									'font-semibold tabular-nums',
									PROBLEM_FACTS.has(key) &&
										value !== '0' &&
										'text-destructive-text',
								)}
							>
								{value}
							</Text>
						)}
					</dd>
				</div>
			))}
		</dl>
	);
}

function InvalidSamplesTable({
	samples,
}: {
	samples: readonly InvalidRowSample[];
}): JSX.Element {
	return (
		<>
			<Text size="xs" variant="secondary">
				{JOB_RESULT_COPY.invalidSamplesHint}
			</Text>
			<Table
				aria-label={JOB_RESULT_COPY.invalidSamples}
				scrollRegionLabel={JOB_RESULT_COPY.invalidSamples}
			>
				<TableHeader>
					<TableRow>
						<TableHead>
							<Text as="span">{JOB_RESULT_COPY.line}</Text>
						</TableHead>
						<TableHead>
							<Text as="span">{JOB_RESULT_COPY.reason}</Text>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{samples.map(({ line, reason }, index) => (
						<TableRow key={`${index}:${line}`}>
							<TableCell>
								<Text as="span" className="tabular-nums">
									{line}
								</Text>
							</TableCell>
							<TableCell className="whitespace-normal">
								<Text as="span" className="break-words">
									{reason}
								</Text>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</>
	);
}

function InvalidSamples({
	samples,
	collapsed,
}: {
	samples: readonly InvalidRowSample[];
	collapsed: boolean;
}): JSX.Element {
	if (collapsed) {
		return (
			<details>
				<summary className="w-fit cursor-pointer">
					<Text as="span" className="font-medium">
						{JOB_RESULT_COPY.invalidSamples}
					</Text>
				</summary>
				<div className="mt-2 flex flex-col gap-2">
					<InvalidSamplesTable samples={samples} />
				</div>
			</details>
		);
	}

	return (
		<div className="flex flex-col gap-2">
			<Text className="font-medium">{JOB_RESULT_COPY.invalidSamples}</Text>
			<InvalidSamplesTable samples={samples} />
		</div>
	);
}

export function JobResultSummary({
	job,
	collapseSamples = false,
	factsAs = 'list',
	className,
}: JobResultSummaryProps): JSX.Element | null {
	const summary = resultSummary(job);
	if (summary === null) return null;

	const { facts, invalidSamples, notFound, deduplicated, pipelineId } = summary;

	return (
		<div className={cn('flex flex-col gap-4', className)}>
			{factsAs === 'figures' ? (
				<ResultFigures facts={facts} />
			) : (
				<FactList facts={facts} />
			)}
			{deduplicated ? (
				<Text className="font-medium">{JOB_RESULT_COPY.deduplicated}</Text>
			) : null}
			{invalidSamples.length > 0 ? (
				<InvalidSamples samples={invalidSamples} collapsed={collapseSamples} />
			) : null}
			{notFound.length > 0 ? (
				<div className="flex flex-col gap-2">
					<Text className="font-medium">{JOB_RESULT_COPY.notFound}</Text>
					<SkuList skus={notFound} label={JOB_RESULT_COPY.notFound} />
				</div>
			) : null}
			{pipelineId !== null ? (
				<Text>
					{JOB_RESULT_COPY.pipelineSummary}{' '}
					<TextLink href={ROUTING_PATH.PIPELINE_DETAILS(pipelineId)}>
						{JOB_RESULT_COPY.viewPipeline}
					</TextLink>
				</Text>
			) : null}
		</div>
	);
}
