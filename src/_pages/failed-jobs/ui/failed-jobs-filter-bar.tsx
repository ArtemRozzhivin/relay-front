'use client';

import { type JSX, useId } from 'react';

import { JOB_TYPE_LABELS, JOB_TYPES, type JobType } from '@/entities/job';

import { cn } from '@/shared/lib';
import {
	Button,
	Input,
	Label,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
	Text,
} from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';
import { type InstantRange, instantToLocalInput } from '../lib';

// Radix Select refuses an empty item value, so "no filter" needs a value of its own.
const ANY = 'any';

type FailedJobsFilterBarProps = {
	type: JobType | undefined;
	range: InstantRange;
	isRangeInverted: boolean;
	canClear: boolean;
	disabled: boolean;
	onTypeChange: (type: JobType | null) => void;
	onRangeChange: (edge: keyof InstantRange, localValue: string) => void;
	onClearFilters: () => void;
	className?: string;
};

export function FailedJobsFilterBar({
	type,
	range,
	isRangeInverted,
	canClear,
	disabled,
	onTypeChange,
	onRangeChange,
	onClearFilters,
	className,
}: FailedJobsFilterBarProps): JSX.Element {
	const typeId = useId();
	const fromId = useId();
	const toId = useId();
	const rangeErrorId = useId();
	const rangeInputProps = {
		disabled,
		'aria-invalid': isRangeInverted || undefined,
		'aria-describedby': isRangeInverted ? rangeErrorId : undefined,
		className: 'w-auto',
	};

	return (
		<div
			role="group"
			aria-label={FAILED_JOBS_COPY.filters}
			className={cn('flex flex-col gap-2', className)}
		>
			<div className="flex flex-wrap items-end gap-4">
				<div className="flex flex-col gap-2">
					<Label htmlFor={typeId}>{FAILED_JOBS_COPY.type}</Label>
					<Select
						value={type ?? ANY}
						disabled={disabled}
						onValueChange={(picked) => {
							onTypeChange(JOB_TYPES.find((known) => known === picked) ?? null);
						}}
					>
						<SelectTrigger id={typeId} className="min-w-44">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={ANY}>{FAILED_JOBS_COPY.anyType}</SelectItem>
							{JOB_TYPES.map((known) => (
								<SelectItem key={known} value={known}>
									{JOB_TYPE_LABELS[known]}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="flex flex-col gap-2">
					<Label htmlFor={fromId}>{FAILED_JOBS_COPY.failedFrom}</Label>
					<Input
						id={fromId}
						type="datetime-local"
						value={instantToLocalInput(range.from)}
						onChange={(event) => onRangeChange('from', event.target.value)}
						{...rangeInputProps}
					/>
				</div>
				<div className="flex flex-col gap-2">
					<Label htmlFor={toId}>{FAILED_JOBS_COPY.failedBefore}</Label>
					<Input
						id={toId}
						type="datetime-local"
						value={instantToLocalInput(range.to)}
						onChange={(event) => onRangeChange('to', event.target.value)}
						{...rangeInputProps}
					/>
				</div>
				{canClear ? (
					<Button
						type="button"
						variant="outline"
						disabled={disabled}
						onClick={onClearFilters}
					>
						{FAILED_JOBS_COPY.clearFilters}
					</Button>
				) : null}
			</div>
			{isRangeInverted ? (
				<Text id={rangeErrorId} role="alert" className="text-destructive-text">
					{FAILED_JOBS_COPY.rangeInverted}
				</Text>
			) : null}
		</div>
	);
}
