import type { JSX } from 'react';

import { Text } from '@/shared/ui';

import { formatCount } from '../lib/format-count';
import type { Job } from '../model/job';
import { type Fact, FactList } from './fact-list';
import { SkuList } from './sku-list';

const PAYLOAD_LABELS = {
	steps: 'Steps',
	durationMs: 'Duration',
	failureRate: 'Failure rate',
	amountCents: 'Amount',
	reference: 'Charge reference',
	delayMs: 'Delay',
	key: 'File key',
	skus: 'Skus',
	pipelineId: 'Pipeline',
} as const;

const PERCENT_FORMAT = new Intl.NumberFormat('en-US', {
	style: 'percent',
	maximumFractionDigits: 1,
});

type JobPayloadViewProps = {
	job: Job;
	className?: string;
};

function milliseconds(value: number): string {
	return `${formatCount(value)} ms`;
}

function code(value: string): JSX.Element {
	return (
		<Text as="span" className="font-mono break-all">
			{value}
		</Text>
	);
}

function payloadFacts(job: Job): Fact[] {
	switch (job.type) {
		case 'MOCK': {
			const { steps, durationMs, failureRate } = job.payload;
			return [
				{
					key: 'steps',
					label: PAYLOAD_LABELS.steps,
					value: formatCount(steps),
				},
				{
					key: 'durationMs',
					label: PAYLOAD_LABELS.durationMs,
					value: milliseconds(durationMs),
				},
				{
					key: 'failureRate',
					label: PAYLOAD_LABELS.failureRate,
					value: PERCENT_FORMAT.format(failureRate),
				},
			];
		}
		case 'CHARGE': {
			const { amountCents, reference, delayMs } = job.payload;
			// The payload names no currency, so the amount stays in cents.
			return [
				{
					key: 'amountCents',
					label: PAYLOAD_LABELS.amountCents,
					value: `${formatCount(amountCents)} cents`,
				},
				{ key: 'reference', label: PAYLOAD_LABELS.reference, value: reference },
				{
					key: 'delayMs',
					label: PAYLOAD_LABELS.delayMs,
					value: milliseconds(delayMs),
				},
			];
		}
		case 'import.csv':
			return [
				{
					key: 'key',
					label: PAYLOAD_LABELS.key,
					value: code(job.payload.key),
					wide: true,
				},
			];
		case 'image.process':
		case 'ai.enrich': {
			const { skus } = job.payload;
			return [
				{
					key: 'skus',
					label: `${PAYLOAD_LABELS.skus} (${formatCount(skus.length)})`,
					value: <SkuList skus={skus} label={PAYLOAD_LABELS.skus} />,
					wide: true,
				},
			];
		}
		case 'pipeline.finalize':
			return [
				{
					key: 'pipelineId',
					label: PAYLOAD_LABELS.pipelineId,
					value: code(job.payload.pipelineId),
					wide: true,
				},
			];
	}

	// Reachable when the API adds a job type after this build.
	return [];
}

export function JobPayloadView({
	job,
	className,
}: JobPayloadViewProps): JSX.Element | null {
	return <FactList facts={payloadFacts(job)} className={className} />;
}
