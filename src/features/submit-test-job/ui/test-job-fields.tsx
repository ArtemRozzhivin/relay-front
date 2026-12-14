'use client';

import type { JSX } from 'react';
import { type Control, Controller, type Path } from 'react-hook-form';

import { TestJobInput } from './test-job-input';

type TextValues = Record<string, string>;

export type TestJobField<TInput extends TextValues> = {
	name: Path<TInput>;
	copy: { label: string; hint: string };
	inputMode?: 'numeric' | 'decimal';
	placeholder?: string;
};

type TestJobFieldsProps<TInput extends TextValues, TValues> = {
	idPrefix: string;
	fields: readonly TestJobField<TInput>[];
	control: Control<TInput, unknown, TValues>;
};

export function TestJobFields<TInput extends TextValues, TValues>({
	idPrefix,
	fields,
	control,
}: TestJobFieldsProps<TInput, TValues>): JSX.Element[] {
	return fields.map(({ name, copy, inputMode, placeholder }) => (
		<Controller
			key={name}
			name={name}
			control={control}
			render={({ field, fieldState }) => (
				<TestJobInput
					id={`${idPrefix}-${name}`}
					label={copy.label}
					hint={copy.hint}
					inputMode={inputMode}
					placeholder={placeholder}
					error={fieldState.error?.message}
					field={field}
				/>
			)}
		/>
	));
}
