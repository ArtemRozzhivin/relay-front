'use client';

import type { JSX, ReactNode } from 'react';

import type { Job } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import { cn } from '@/shared/lib';

import { PIPELINE_STAGES_COPY as COPY } from '../config';
import { derivePipelineStages } from '../lib';
import { useImportQuiet } from '../model';
import { CompactStages } from './compact-stages';
import { BatchStageBody, ImportStageBody, StageDetail } from './stage-bodies';
import { StageCard } from './stage-card';

export type PipelineStagesProps = {
	pipeline: Pipeline;
	importJob?: Job | null;
	importJobLoading?: boolean;
	variant?: 'full' | 'compact';
	summaryAction?: ReactNode;
	className?: string;
};

export function PipelineStages({
	pipeline,
	importJob,
	importJobLoading = false,
	variant = 'full',
	summaryAction,
	className,
}: PipelineStagesProps): JSX.Element {
	const stages = derivePipelineStages(pipeline, importJob);
	const finishing = useImportQuiet(stages.import.job);

	if (variant === 'compact') {
		return (
			<CompactStages
				stages={stages}
				finishing={finishing}
				className={className}
			/>
		);
	}

	const { summary } = stages;
	const hasSummaryBody = summary.detail !== null || summaryAction != null;

	return (
		<ol
			aria-label={COPY.listLabel}
			className={cn('grid gap-4 md:grid-cols-2', className)}
		>
			<li className="min-w-0 md:col-span-2">
				<StageCard stage={stages.import}>
					<ImportStageBody
						stage={stages.import}
						finishing={finishing}
						loading={importJobLoading}
						summaryInvalidRows={pipeline.summary?.import?.invalid ?? null}
					/>
				</StageCard>
			</li>
			<li className="min-w-0">
				<StageCard stage={stages.enrich}>
					<BatchStageBody stage={stages.enrich} />
				</StageCard>
			</li>
			<li className="min-w-0">
				<StageCard stage={stages.images}>
					<BatchStageBody stage={stages.images} />
				</StageCard>
			</li>
			<li className="min-w-0 md:col-span-2">
				<StageCard stage={summary}>
					{hasSummaryBody ? (
						<>
							<StageDetail detail={summary.detail} />
							{summaryAction}
						</>
					) : null}
				</StageCard>
			</li>
		</ol>
	);
}
