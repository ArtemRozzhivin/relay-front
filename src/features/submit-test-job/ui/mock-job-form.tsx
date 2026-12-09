'use client';

import type { JSX } from 'react';
import { Controller } from 'react-hook-form';

import type { RetryAfterCountdown } from '@/shared/lib/hooks';

import { MAX_ATTEMPTS_COPY, MOCK_JOB_COPY } from '../config';
import { useMockJobForm } from '../model';
import { TestJobCard } from './test-job-card';
import { TestJobInput } from './test-job-input';

const FIELDS = [
	{ name: 'durationMs', copy: MOCK_JOB_COPY.durationMs, inputMode: 'numeric' },
	{ name: 'steps', copy: MOCK_JOB_COPY.steps, inputMode: 'numeric' },
	{
		name: 'failureRate',
		copy: MOCK_JOB_COPY.failureRate,
		inputMode: 'decimal',
	},
	{ name: 'maxAttempts', copy: MAX_ATTEMPTS_COPY, inputMode: 'numeric' },
] as const;

type MockJobFormProps = {
	rateLimit: RetryAfterCountdown;
};

export function MockJobForm({ rateLimit }: MockJobFormProps): JSX.Element {
	const form = useMockJobForm({ rateLimit });

	return (
		<TestJobCard
			title={MOCK_JOB_COPY.title}
			description={MOCK_JOB_COPY.description}
			submitLabel={MOCK_JOB_COPY.submit}
			form={form}
			rateLimit={rateLimit}
		>
			{FIELDS.map(({ name, copy, inputMode }) => (
				<Controller
					key={name}
					name={name}
					control={form.control}
					render={({ field }) => (
						<TestJobInput
							id={`mock-job-${name}`}
							label={copy.label}
							hint={copy.hint}
							inputMode={inputMode}
							error={form.errors[name]?.message}
							field={field}
						/>
					)}
				/>
			))}
		</TestJobCard>
	);
}
