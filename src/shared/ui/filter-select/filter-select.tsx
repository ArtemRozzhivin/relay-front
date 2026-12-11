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
	disabled = false,
	className,
}: FilterSelectProps<TValue>): JSX.Element {
	const id = useId();

	return (
		<div className={cn('flex flex-col gap-2', className)}>
			<Label htmlFor={id}>{label}</Label>
			<Select
				value={value ?? ANY}
				disabled={disabled}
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
