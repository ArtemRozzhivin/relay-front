import type { JSX } from 'react';

import { formatCount } from '@/shared/lib';
import { type Fact, FactList, Text } from '@/shared/ui';

import { JOB_PAYLOAD_LABELS } from '../config/job-labels';
import { formatCents, formatMs } from '../lib/format-units';
import type { Job } from '../model/job';
import { SkuList } from './sku-list';

const PERCENT_FORMAT = new Intl.NumberFormat('en-US', {
	style: 'percent',
	maximumFractionDigits: 1,
});

type JobPayloadViewProps = {
	job: Job;
	className?: string;
};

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
					label: JOB_PAYLOAD_LABELS.steps,
					value: formatCount(steps),
				},
				{
					key: 'durationMs',
					label: JOB_PAYLOAD_LABELS.durationMs,
					value: formatMs(durationMs),
				},
				{
					key: 'failureRate',
					label: JOB_PAYLOAD_LABELS.failureRate,
					value: PERCENT_FORMAT.format(failureRate),
				},
			];
		}
		case 'CHARGE': {
			const { amountCents, reference, delayMs } = job.payload;
			return [
				{
					key: 'amountCents',
					label: JOB_PAYLOAD_LABELS.amountCents,
					value: formatCents(amountCents),
				},
				{
					key: 'reference',
					label: JOB_PAYLOAD_LABELS.reference,
					value: reference,
				},
				{
					key: 'delayMs',
					label: JOB_PAYLOAD_LABELS.delayMs,
					value: formatMs(delayMs),
				},
			];
		}
		case 'import.csv':
			return [
				{
					key: 'key',
					label: JOB_PAYLOAD_LABELS.key,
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
					label: `${JOB_PAYLOAD_LABELS.skus} (${formatCount(skus.length)})`,
					value: <SkuList skus={skus} label={JOB_PAYLOAD_LABELS.skus} />,
					wide: true,
				},
			];
		}
		case 'pipeline.finalize':
			return [
				{
					key: 'pipelineId',
					label: JOB_PAYLOAD_LABELS.pipelineId,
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
