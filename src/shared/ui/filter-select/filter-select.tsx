'use client';

import { type JSX, useId } from 'react';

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
			<Label htmlFor={id} className={cn(isInside && 'sr-only')}>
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
					className={cn(
						isInside ? 'w-full' : 'min-w-44',
						isInside && value !== undefined && 'border-primary-text',
					)}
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
