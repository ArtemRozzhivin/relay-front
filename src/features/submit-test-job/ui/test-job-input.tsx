import type { ChangeEvent, JSX, Ref } from 'react';

import { Input, Label, Text } from '@/shared/ui';

import { SUBMIT_TEST_JOB_COPY } from '../config';

type TestJobInputField = {
	name: string;
	value: string;
	onChange: (event: ChangeEvent<HTMLInputElement>) => void;
	onBlur: () => void;
	ref: Ref<HTMLInputElement>;
	disabled?: boolean;
};

type TestJobInputProps = {
	id: string;
	label: string;
	hint: string;
	field: TestJobInputField;
	error?: string;
	inputMode?: 'numeric' | 'decimal';
	required?: boolean;
};

export function TestJobInput({
	id,
	label,
	hint,
	field,
	error,
	inputMode,
	required = false,
}: TestJobInputProps): JSX.Element {
	const hintId = `${id}-hint`;
	const errorId = `${id}-error`;

	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-baseline gap-1">
				<Label htmlFor={id}>{label}</Label>
				{required ? (
					// For sighted users: aria-required already says it to screen readers.
					<Text as="span" size="sm" variant="secondary" aria-hidden="true">
						{SUBMIT_TEST_JOB_COPY.required}
					</Text>
				) : null}
			</div>
			<Input
				{...field}
				id={id}
				type="text"
				inputMode={inputMode}
				autoComplete="off"
				spellCheck={false}
				aria-required={required}
				aria-invalid={Boolean(error)}
				aria-describedby={error ? `${hintId} ${errorId}` : hintId}
			/>
			<Text id={hintId} size="sm" variant="secondary">
				{hint}
			</Text>
			{error ? (
				<Text id={errorId} size="sm" className="text-destructive-text">
					{error}
				</Text>
			) : null}
		</div>
	);
}
