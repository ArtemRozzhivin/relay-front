'use client';

import { type JSX, useId } from 'react';

import {
	JOB_TYPE_LABELS,
	type JobType,
	pickableJobTypes,
} from '@/entities/job';

import { cn } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, FilterSelect, Input, Label, Text } from '@/shared/ui';

import { dateIncomplete, FAILED_JOBS_COPY } from '../config';
import type { InstantRange } from '../lib';
import type { DateInputDraft } from '../model';

type Edge = keyof InstantRange;

const DATE_LABELS: Record<Edge, string> = {
	from: FAILED_JOBS_COPY.failedFrom,
	to: FAILED_JOBS_COPY.failedBefore,
};

const EDGES: readonly Edge[] = ['from', 'to'];

type FailedJobsFilterBarProps = {
	type: JobType | undefined;
	dates: Record<Edge, DateInputDraft>;
	datesKey: number;
	isRangeInverted: boolean;
	canClear: boolean;
	disabled: boolean;
	onTypeChange: (type: JobType | null) => void;
	onDateChange: (edge: Edge, localValue: string, isBadInput: boolean) => void;
	onDateLeave: (edge: Edge) => void;
	onClearFilters: () => void;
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
	className,
}: FailedJobsFilterBarProps): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();
	const fromId = useId();
	const toId = useId();
	const fromErrorId = useId();
	const toErrorId = useId();
	const rangeErrorId = useId();
	const ids: Record<Edge, { input: string; error: string }> = {
		from: { input: fromId, error: fromErrorId },
		to: { input: toId, error: toErrorId },
	};

	const dateInput = (edge: Edge): JSX.Element => {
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
		<div
			role="group"
			aria-label={FAILED_JOBS_COPY.filters}
			className={cn('flex flex-col gap-2', className)}
		>
			<div className="flex flex-wrap items-end gap-4">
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
					<Button
						ref={rescueFocus}
						type="button"
						variant="outline"
						disabled={disabled}
						onClick={onClearFilters}
					>
						{FAILED_JOBS_COPY.clearFilters}
					</Button>
				) : null}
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
