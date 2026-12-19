'use client';

import type { JSX, ReactNode } from 'react';

import type { Job } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import { cn } from '@/shared/lib';
import { Panel } from '@/shared/ui';

import { PIPELINE_STAGES_COPY as COPY } from '../config';
import { derivePipelineStages } from '../lib';
import { useImportQuiet } from '../model';
import { CompactStages } from './compact-stages';
import { BatchStageBody, ImportStageBody, StageDetail } from './stage-bodies';
import { StageSection } from './stage-section';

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

	// No badges: the page's relay track already shows each stage's state.
	return (
		<Panel className={className}>
			<ol aria-label={COPY.detailsLabel} className="grid md:grid-cols-2">
				<StageSection stage={stages.import} className="border-b md:col-span-2">
					<ImportStageBody
						stage={stages.import}
						finishing={finishing}
						loading={importJobLoading}
						summaryInvalidRows={pipeline.summary?.import?.invalid ?? null}
					/>
				</StageSection>
				<StageSection
					stage={stages.enrich}
					className={cn(
						'max-md:border-b md:border-r',
						hasSummaryBody && 'border-b',
					)}
				>
					<BatchStageBody stage={stages.enrich} />
				</StageSection>
				<StageSection
					stage={stages.images}
					className={cn(hasSummaryBody && 'border-b')}
				>
					<BatchStageBody stage={stages.images} />
				</StageSection>
				{hasSummaryBody ? (
					<StageSection stage={summary} className="md:col-span-2">
						<StageDetail detail={summary.detail} />
						{summaryAction}
					</StageSection>
				) : null}
			</ol>
		</Panel>
	);
}
