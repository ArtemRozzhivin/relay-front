'use client';

import type { JSX } from 'react';

import {
	PIPELINE_STATUS_LABELS,
	PIPELINE_STATUSES,
	type PipelineStatus,
} from '@/entities/pipeline';

import { FilterSelect } from '@/shared/ui';

import { PIPELINES_COPY } from '../config';

type PipelinesFilterBarProps = {
	status: PipelineStatus | undefined;
	onStatusChange: (status: PipelineStatus | null) => void;
};

export function PipelinesFilterBar({
	status,
	onStatusChange,
}: PipelinesFilterBarProps): JSX.Element {
	return (
		<div
			role="group"
			aria-label={PIPELINES_COPY.filters}
			className="flex flex-wrap gap-4"
		>
			<FilterSelect
				label={PIPELINES_COPY.status}
				anyLabel={PIPELINES_COPY.anyStatus}
				values={PIPELINE_STATUSES}
				labels={PIPELINE_STATUS_LABELS}
				value={status}
				onChange={onStatusChange}
			/>
		</div>
	);
}
