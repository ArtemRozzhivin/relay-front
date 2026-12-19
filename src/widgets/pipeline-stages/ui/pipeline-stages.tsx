'use client';

import type { JSX, ReactNode } from 'react';

import type { Job } from '@/entities/job';
import type { Pipeline, PipelineSummary } from '@/entities/pipeline';

import { cn } from '@/shared/lib';
import { Panel } from '@/shared/ui';

import { PIPELINE_STAGES_COPY as COPY } from '../config';
import {
	batchDetailsScope,
	derivePipelineStages,
	importDetailsScope,
	type PipelineStage,
} from '../lib';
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
	record?: PipelineSummary | null;
	heading?: ReactNode;
	className?: string;
};

type DetailsSection = {
	stage: PipelineStage;
	body: ReactNode;
};

/**
 * The full variant shows what each stage did, leaving out what `record` (the summary the page
 * shows) already says, and renders nothing, `heading` included, when nothing is left.
 */
export function PipelineStages({
	pipeline,
	importJob,
	importJobLoading = false,
	variant = 'full',
	summaryAction,
	record = null,
	heading,
	className,
}: PipelineStagesProps): JSX.Element | null {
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

	const importScope = importDetailsScope(
		stages.import,
		record,
		stages.import.job !== null || importJobLoading,
	);
	const enrichScope = batchDetailsScope(stages.enrich, record);
	const imagesScope = batchDetailsScope(stages.images, record);
	const { summary } = stages;

	const sections: DetailsSection[] = [];
	if (importScope !== 'none') {
		sections.push({
			stage: stages.import,
			body: (
				<ImportStageBody
					stage={stages.import}
					scope={importScope}
					finishing={finishing}
					loading={importJobLoading}
				/>
			),
		});
	}
	if (enrichScope !== 'none') {
		sections.push({
			stage: stages.enrich,
			body: <BatchStageBody stage={stages.enrich} scope={enrichScope} />,
		});
	}
	if (imagesScope !== 'none') {
		sections.push({
			stage: stages.images,
			body: <BatchStageBody stage={stages.images} scope={imagesScope} />,
		});
	}
	if (summary.detail !== null || summaryAction != null) {
		sections.push({
			stage: summary,
			body: (
				<>
					<StageDetail detail={summary.detail} />
					{summaryAction}
				</>
			),
		});
	}

	if (sections.length === 0) return null;

	const paired = enrichScope !== 'none' && imagesScope !== 'none';

	// No badges: the page's relay track already shows each stage's state.
	return (
		<>
			{heading}
			<Panel className={className}>
				<ol aria-label={COPY.detailsLabel} className="grid md:grid-cols-2">
					{sections.map(({ stage, body }, index) => {
						const half =
							paired && (stage.key === 'enrich' || stage.key === 'images');
						const rightHalf = half && stage.key === 'images';

						return (
							<StageSection
								key={stage.key}
								stage={stage}
								className={cn(
									!half && 'md:col-span-2',
									index > 0 && 'border-t',
									// On a wide screen it sits beside AI enrichment and shares that section's top edge.
									rightHalf && 'md:border-l',
									rightHalf && index === 1 && 'md:border-t-0',
								)}
							>
								{body}
							</StageSection>
						);
					})}
				</ol>
			</Panel>
		</>
	);
}
