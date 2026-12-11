import type { BaseSyntheticEvent, RefObject } from 'react';
import type { Control, FieldErrors, FieldValues } from 'react-hook-form';

import type { TestJobAction, TestJobOutcome } from './use-test-job-submission';

export interface TestJobForm<TInput extends FieldValues, TValues> {
	formRef: RefObject<HTMLFormElement | null>;
	control: Control<TInput, unknown, TValues>;
	errors: FieldErrors<TInput>;
	onSubmit: (event?: BaseSyntheticEvent) => Promise<void>;
	formError: string | null;
	outcome: TestJobOutcome | null;
	pending: TestJobAction | null;
	sendAgain: () => Promise<void>;
}
