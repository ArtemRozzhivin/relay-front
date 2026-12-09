'use client';

import { type JSX, useId } from 'react';

import {
	JOB_STATUS_LABELS,
	JOB_STATUSES,
	JOB_TYPE_LABELS,
	type JobStatus,
	type JobType,
	pickableJobTypes,
} from '@/entities/job';

import { cn } from '@/shared/lib';
import {
	Label,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/shared/ui';

// Radix Select refuses an empty item value, so "no filter" needs a value of its own.
const ANY = 'any';

type FilterSelectProps<TValue extends string> = {
	label: string;
	anyLabel: string;
	values: readonly TValue[];
	labels: Record<TValue, string>;
	value: TValue | undefined;
	onChange: (value: TValue | null) => void;
};

function FilterSelect<TValue extends string>({
	label,
	anyLabel,
	values,
	labels,
	value,
	onChange,
}: FilterSelectProps<TValue>): JSX.Element {
	const id = useId();

	return (
		<div className="flex flex-col gap-2">
			<Label htmlFor={id}>{label}</Label>
			<Select
				value={value ?? ANY}
				onValueChange={(picked) => {
					onChange(values.find((known) => known === picked) ?? null);
				}}
			>
				<SelectTrigger id={id} className="min-w-44">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={ANY}>{anyLabel}</SelectItem>
					{values.map((known) => (
						<SelectItem key={known} value={known}>
							{labels[known]}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}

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
			aria-label="Filters"
			className={cn('flex flex-wrap gap-4', className)}
		>
			<FilterSelect
				label="Status"
				anyLabel="Any status"
				values={JOB_STATUSES}
				labels={JOB_STATUS_LABELS}
				value={status}
				onChange={onStatusChange}
			/>
			<FilterSelect
				label="Type"
				anyLabel="Any type"
				values={pickableJobTypes()}
				labels={JOB_TYPE_LABELS}
				value={type}
				onChange={onTypeChange}
			/>
		</div>
	);
}
