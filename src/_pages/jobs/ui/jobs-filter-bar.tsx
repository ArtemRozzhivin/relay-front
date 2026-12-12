'use client';

import type { JSX } from 'react';

import {
	JOB_STATUS_LABELS,
	JOB_STATUSES,
	JOB_TYPE_LABELS,
	type JobStatus,
	type JobType,
	pickableJobTypes,
} from '@/entities/job';

import { cn } from '@/shared/lib';
import { FilterSelect } from '@/shared/ui';

import { JOBS_COPY } from '../config';

type JobsFilterBarProps = {
	status: JobStatus | undefined;
	type: JobType | undefined;
	onStatusChange: (status: JobStatus | null) => void;
	onTypeChange: (type: JobType | null) => void;
	className?: string;
};

export function JobsFilterBar({
	status,
	type,
	onStatusChange,
	onTypeChange,
	className,
}: JobsFilterBarProps): JSX.Element {
	return (
		<div
			role="group"
			aria-label={JOBS_COPY.filters}
			className={cn('flex flex-wrap gap-4', className)}
		>
			<FilterSelect
				label={JOBS_COPY.status}
				anyLabel={JOBS_COPY.anyStatus}
				values={JOB_STATUSES}
				labels={JOB_STATUS_LABELS}
				value={status}
				onChange={onStatusChange}
			/>
			<FilterSelect
				label={JOBS_COPY.type}
				anyLabel={JOBS_COPY.anyType}
				values={pickableJobTypes()}
				labels={JOB_TYPE_LABELS}
				value={type}
				onChange={onTypeChange}
			/>
		</div>
	);
}
