import type { JSX } from 'react';
import Link from 'next/link';

import { ROUTING_PATH } from '@/shared/config';
import { cn } from '@/shared/lib';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Text,
} from '@/shared/ui';

import { resultSummary } from '../lib';
import type { InvalidRowSample, Job } from '../model/job';
import { FactList } from './fact-list';
import { SkuList } from './sku-list';

const RESULT_COPY = {
	invalidSamples: 'Sample bad rows',
	invalidSamplesHint:
		'Line numbers count the header as line 1, as a spreadsheet does.',
	line: 'Line',
	reason: 'Reason',
	notFound: 'Skus not found',
	deduplicated:
		'Deduplicated: a retry found this payment already made, so it was charged exactly once.',
	pipelineSummary: 'This step writes the pipeline’s summary.',
	viewPipeline: 'View the pipeline',
} as const;

type JobResultSummaryProps = {
	job: Job;
	className?: string;
};

function InvalidSamples({
	samples,
}: {
	samples: readonly InvalidRowSample[];
}): JSX.Element {
	return (
		<div className="flex flex-col gap-2">
			<Text className="font-medium">{RESULT_COPY.invalidSamples}</Text>
			<Text size="xs" variant="secondary">
				{RESULT_COPY.invalidSamplesHint}
			</Text>
			<Table
				aria-label={RESULT_COPY.invalidSamples}
				scrollRegionLabel={RESULT_COPY.invalidSamples}
			>
				<TableHeader>
					<TableRow>
						<TableHead>
							<Text as="span">{RESULT_COPY.line}</Text>
						</TableHead>
						<TableHead>
							<Text as="span">{RESULT_COPY.reason}</Text>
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
		</div>
	);
}

export function JobResultSummary({
	job,
	className,
}: JobResultSummaryProps): JSX.Element | null {
	const summary = resultSummary(job);
	if (summary === null) return null;

	const { facts, invalidSamples, notFound, deduplicated, pipelineId } = summary;

	return (
		<div className={cn('flex flex-col gap-4', className)}>
			<FactList facts={facts} />
			{deduplicated ? (
				<Text className="font-medium">{RESULT_COPY.deduplicated}</Text>
			) : null}
			{invalidSamples.length > 0 ? (
				<InvalidSamples samples={invalidSamples} />
			) : null}
			{notFound.length > 0 ? (
				<div className="flex flex-col gap-2">
					<Text className="font-medium">{RESULT_COPY.notFound}</Text>
					<SkuList skus={notFound} label={RESULT_COPY.notFound} />
				</div>
			) : null}
			{pipelineId !== null ? (
				<Text>
					{RESULT_COPY.pipelineSummary}{' '}
					<Link
						href={ROUTING_PATH.PIPELINE_DETAILS(pipelineId)}
						className="font-medium text-primary-text underline underline-offset-4"
					>
						{RESULT_COPY.viewPipeline}
					</Link>
				</Text>
			) : null}
		</div>
	);
}
