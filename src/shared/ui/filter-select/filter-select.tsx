'use client';

import { type JSX, useId } from 'react';
import { cva } from 'class-variance-authority';

import { cn } from '@/shared/lib';

import { Label } from '../label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '../select';

// Radix Select refuses an empty item value, so "no filter" needs a value of its own.
const ANY = 'any';

const filterLabel = cva('', {
	variants: { labelPosition: { above: '', inside: 'sr-only' } },
});

const filterTrigger = cva('', {
	variants: {
		labelPosition: { above: 'min-w-44', inside: 'w-full' },
		isSet: { true: '', false: '' },
	},
	compoundVariants: [
		{ labelPosition: 'inside', isSet: true, className: 'border-primary-text' },
	],
});

interface FilterSelectProps<TValue extends string> {
	label: string;
	anyLabel: string;
	values: readonly TValue[];
	labels: Record<TValue, string>;
	value: TValue | undefined;
	onChange: (value: TValue | null) => void;
	labelPosition?: 'above' | 'inside';
	disabled?: boolean;
	className?: string;
}

export function FilterSelect<TValue extends string>({
	label,
	anyLabel,
	values,
	labels,
	value,
	onChange,
	labelPosition = 'above',
	disabled = false,
	className,
}: FilterSelectProps<TValue>): JSX.Element {
	const id = useId();
	const isInside = labelPosition === 'inside';

	return (
		<div className={cn('flex flex-col gap-2', className)}>
			<Label htmlFor={id} className={filterLabel({ labelPosition })}>
				{label}
			</Label>
			<Select
				value={value ?? ANY}
				disabled={disabled}
				onValueChange={(picked) => {
					onChange(values.find((known) => known === picked) ?? null);
				}}
			>
				<SelectTrigger
					id={id}
					className={filterTrigger({
						labelPosition,
						isSet: value !== undefined,
					})}
				>
					{isInside ? (
						<span className="flex min-w-0 items-center gap-1.5">
							{/* The label element names the control: this copy is for the eye only. */}
							<span aria-hidden="true" className="text-muted-foreground">
								{label}
							</span>
							<SelectValue />
						</span>
					) : (
						<SelectValue />
					)}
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
