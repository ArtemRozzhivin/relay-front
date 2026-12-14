import type { BaseSyntheticEvent, RefObject } from 'react';
import type { Control, FieldValues } from 'react-hook-form';

import type { TestJobAction, TestJobOutcome } from './use-test-job-submission';

export interface TestJobFormState {
	formRef: RefObject<HTMLFormElement | null>;
	onSubmit: (event?: BaseSyntheticEvent) => Promise<void>;
	formError: string | null;
	outcome: TestJobOutcome | null;
	answer: TestJobOutcome | null;
	isOutcomeStale: boolean;
	pending: TestJobAction | null;
	sendAgain: () => Promise<void>;
	isBlocked: boolean;
	remaining: number;
}

export interface TestJobForm<
	TInput extends FieldValues,
	TValues,
> extends TestJobFormState {
	control: Control<TInput, unknown, TValues>;
}
