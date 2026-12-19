'use client';

import { type JSX, type ReactNode, useId } from 'react';

import {
	JOB_TYPE_LABELS,
	type JobType,
	pickableJobTypes,
} from '@/entities/job';

import { cn } from '@/shared/lib';
import {
	ClearFiltersButton,
	FilterSelect,
	Input,
	Label,
	Text,
} from '@/shared/ui';

import { dateIncomplete, FAILED_JOBS_COPY } from '../config';
import type { DateEdge, UseDateRangeDraftReturn } from '../model';

const DATE_LABELS: Record<DateEdge, string> = {
	from: FAILED_JOBS_COPY.failedFrom,
	to: FAILED_JOBS_COPY.failedBefore,
};

const EDGES: readonly DateEdge[] = ['from', 'to'];

type FailedJobsFilterBarProps = {
	type: JobType | undefined;
	dates: UseDateRangeDraftReturn['inputs'];
	datesKey: UseDateRangeDraftReturn['inputsKey'];
	isRangeInverted: boolean;
	canClear: boolean;
	disabled: boolean;
	onTypeChange: (type: JobType | null) => void;
	onDateChange: UseDateRangeDraftReturn['change'];
	onDateLeave: UseDateRangeDraftReturn['leave'];
	onClearFilters: () => void;
	action?: ReactNode;
	className?: string;
};

export function FailedJobsFilterBar({
	type,
	dates,
	datesKey,
	isRangeInverted,
	canClear,
	disabled,
	onTypeChange,
	onDateChange,
	onDateLeave,
	onClearFilters,
	action,
	className,
}: FailedJobsFilterBarProps): JSX.Element {
	const fromId = useId();
	const toId = useId();
	const fromErrorId = useId();
	const toErrorId = useId();
	const rangeErrorId = useId();
	const ids: Record<DateEdge, { input: string; error: string }> = {
		from: { input: fromId, error: fromErrorId },
		to: { input: toId, error: toErrorId },
	};

	const dateInput = (edge: DateEdge): JSX.Element => {
		const { isIncomplete } = dates[edge];
		const describedBy = [
			isIncomplete ? ids[edge].error : null,
			isRangeInverted ? rangeErrorId : null,
		].filter((id) => id !== null);

		return (
			<div className="flex flex-col gap-2">
				<Label htmlFor={ids[edge].input}>{DATE_LABELS[edge]}</Label>
				<Input
					key={datesKey}
					id={ids[edge].input}
					type="datetime-local"
					value={dates[edge].value}
					onChange={(event) =>
						onDateChange(
							edge,
							event.target.value,
							event.target.validity.badInput,
						)
					}
					onBlur={() => onDateLeave(edge)}
					disabled={disabled}
					aria-invalid={isIncomplete || isRangeInverted || undefined}
					aria-describedby={
						describedBy.length > 0 ? describedBy.join(' ') : undefined
					}
					className="w-auto"
				/>
			</div>
		);
	};

	return (
		<div className={cn('flex flex-col gap-2', className)}>
			<div className="flex flex-wrap items-end gap-x-6 gap-y-3">
				<div
					role="group"
					aria-label={FAILED_JOBS_COPY.filters}
					className="flex flex-wrap items-end gap-4"
				>
					<FilterSelect
						label={FAILED_JOBS_COPY.type}
						anyLabel={FAILED_JOBS_COPY.anyType}
						values={pickableJobTypes()}
						labels={JOB_TYPE_LABELS}
						value={type}
						onChange={onTypeChange}
						disabled={disabled}
					/>
					{dateInput('from')}
					{dateInput('to')}
					{canClear ? (
						<ClearFiltersButton disabled={disabled} onClick={onClearFilters} />
					) : null}
				</div>
				{action === undefined ? null : <div className="ml-auto">{action}</div>}
			</div>
			{EDGES.filter((edge) => dates[edge].isIncomplete).map((edge) => (
				<Text
					key={edge}
					id={ids[edge].error}
					role="alert"
					className="text-destructive-text"
				>
					{dateIncomplete(DATE_LABELS[edge])}
				</Text>
			))}
			{isRangeInverted ? (
				<Text id={rangeErrorId} role="alert" className="text-destructive-text">
					{FAILED_JOBS_COPY.rangeInverted}
				</Text>
			) : null}
		</div>
	);
}
