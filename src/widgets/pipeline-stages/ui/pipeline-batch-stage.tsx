'use client';

import type { JSX } from 'react';

import type { Pipeline } from '@/entities/pipeline';

import { cn } from '@/shared/lib';
import { Badge, Text } from '@/shared/ui';

import { type BatchStageKey, derivePipelineStages } from '../lib';
import { BatchProgress } from './stage-bodies';

type PipelineBatchStageProps = {
	pipeline: Pipeline;
	stage: BatchStageKey;
	className?: string;
};

export function PipelineBatchStage({
	pipeline,
	stage: key,
	className,
}: PipelineBatchStageProps): JSX.Element {
	const stage = derivePipelineStages(pipeline)[key];

	return (
		<div className={cn('flex min-w-40 flex-col gap-1', className)}>
			<Badge tone={stage.tone}>{stage.label}</Badge>
			<BatchProgress stage={stage} />
			{/* The batch counts only: a row has no room for the longer notes its page shows. */}
			{stage.counts === null ? null : (
				<Text as="span" size="xs" variant="secondary" className="tabular-nums">
					{stage.detail}
				</Text>
			)}
		</div>
	);
}
