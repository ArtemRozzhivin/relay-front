'use client';

import type { JSX } from 'react';

import { JobProgressBar } from '@/entities/job';

import { cn } from '@/shared/lib';
import { Badge, Text } from '@/shared/ui';

import { PIPELINE_STAGES_COPY as COPY } from '../config';
import type { DerivedPipelineStages, PipelineStage } from '../lib';
import { BatchProgress, FinishingImport, StageDetail } from './stage-bodies';

function CompactStageBody({
	stage,
	finishing,
}: {
	stage: PipelineStage;
	finishing: boolean;
}): JSX.Element {
	if (
		stage.key === 'import' &&
		stage.job !== null &&
		stage.state === 'running'
	) {
		return (
			<>
				<JobProgressBar job={stage.job} />
				<FinishingImport finishing={finishing} />
			</>
		);
	}

	return (
		<>
			{stage.key === 'enrich' || stage.key === 'images' ? (
				<BatchProgress stage={stage} />
			) : null}
			<StageDetail detail={stage.detail} />
		</>
	);
}

type CompactStagesProps = {
	stages: DerivedPipelineStages;
	finishing: boolean;
	className?: string;
};

export function CompactStages({
	stages,
	finishing,
	className,
}: CompactStagesProps): JSX.Element {
	const ordered = [stages.import, stages.enrich, stages.images, stages.summary];

	return (
		<ol
			aria-label={COPY.listLabel}
			className={cn('flex flex-col gap-3', className)}
		>
			{ordered.map((stage) => (
				<li key={stage.key} className="flex min-w-0 flex-col gap-1">
					<div className="flex items-center justify-between gap-3">
						<Text as="span" className="font-medium">
							{stage.title}
						</Text>
						<Badge tone={stage.tone}>{stage.label}</Badge>
					</div>
					<CompactStageBody stage={stage} finishing={finishing} />
				</li>
			))}
		</ol>
	);
}
