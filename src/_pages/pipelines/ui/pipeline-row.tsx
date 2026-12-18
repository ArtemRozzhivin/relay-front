'use client';

import { type JSX, memo } from 'react';

import { PipelineBatchStage } from '@/widgets/pipeline-stages';

import {
	isSummaryStepFailed,
	type Pipeline,
	pipelineStatusView,
} from '@/entities/pipeline';

import { ROUTING_PATH } from '@/shared/config';
import {
	formatCount,
	formatRelativeTime,
	RELATIVE_TIME_REFRESH_MS,
} from '@/shared/lib';
import { useNow } from '@/shared/lib/hooks';
import {
	RelativeTime,
	StatusBadge,
	TableCell,
	TableRow,
	Text,
	TextLink,
} from '@/shared/ui';

import { PIPELINES_COPY } from '../config';

function Count({ value }: { value: number | undefined }): JSX.Element | null {
	return value === undefined ? null : (
		<Text as="span" className="tabular-nums">
			{formatCount(value)}
		</Text>
	);
}

type PipelineRowProps = {
	pipeline: Pipeline;
};

export const PipelineRow = memo(function PipelineRow({
	pipeline,
}: PipelineRowProps): JSX.Element {
	// The link's hidden row name says how long ago it started.
	useNow(RELATIVE_TIME_REFRESH_MS);
	const { label, tone } = pipelineStatusView(pipeline.status);
	const importCounts = pipeline.summary?.import;

	return (
		<TableRow>
			<TableCell>
				<RelativeTime iso={pipeline.createdAt} />
			</TableCell>
			<TableCell>
				<StatusBadge
					label={label}
					tone={tone}
					detail={
						isSummaryStepFailed(pipeline)
							? PIPELINES_COPY.summaryStepFailed
							: null
					}
				/>
			</TableCell>
			<TableCell>
				<PipelineBatchStage pipeline={pipeline} stage="enrich" />
			</TableCell>
			<TableCell>
				<PipelineBatchStage pipeline={pipeline} stage="images" />
			</TableCell>
			<TableCell>
				<Count value={importCounts?.imported} />
			</TableCell>
			<TableCell>
				<Count value={importCounts?.invalid} />
			</TableCell>
			<TableCell>
				<Text as="span">
					<TextLink
						href={ROUTING_PATH.PIPELINE_DETAILS(pipeline.id)}
						underline="hover"
					>
						{PIPELINES_COPY.viewPipeline}
						<span className="sr-only">
							{PIPELINES_COPY.rowName(formatRelativeTime(pipeline.createdAt))}
						</span>
					</TextLink>
				</Text>
			</TableCell>
		</TableRow>
	);
});
