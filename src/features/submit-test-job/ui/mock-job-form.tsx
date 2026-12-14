'use client';

import type { JSX } from 'react';

import type { RetryAfterCountdown } from '@/shared/lib/hooks';

import { MAX_ATTEMPTS_COPY, MOCK_JOB_COPY } from '../config';
import { MOCK_JOB_FORM, type MockJobInput, useTestJobForm } from '../model';
import { TestJobCard } from './test-job-card';
import { type TestJobField, TestJobFields } from './test-job-fields';

const FIELDS: readonly TestJobField<MockJobInput>[] = [
	{ name: 'durationMs', copy: MOCK_JOB_COPY.durationMs, inputMode: 'numeric' },
	{ name: 'steps', copy: MOCK_JOB_COPY.steps, inputMode: 'numeric' },
	{
		name: 'failureRate',
		copy: MOCK_JOB_COPY.failureRate,
		inputMode: 'decimal',
	},
	{ name: 'maxAttempts', copy: MAX_ATTEMPTS_COPY, inputMode: 'numeric' },
];

type MockJobFormProps = {
	rateLimit: RetryAfterCountdown;
};

export function MockJobForm({ rateLimit }: MockJobFormProps): JSX.Element {
	const form = useTestJobForm(MOCK_JOB_FORM, rateLimit);

	return (
		<TestJobCard
			title={MOCK_JOB_COPY.title}
			description={MOCK_JOB_COPY.description}
			submitLabel={MOCK_JOB_COPY.submit}
			form={form}
		>
			<TestJobFields
				idPrefix="mock-job"
				fields={FIELDS}
				control={form.control}
			/>
		</TestJobCard>
	);
}
