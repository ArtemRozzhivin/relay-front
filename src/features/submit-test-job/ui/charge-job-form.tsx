'use client';

import type { JSX } from 'react';

import type { RetryAfterCountdown } from '@/shared/lib/hooks';

import { CHARGE_JOB_COPY, MAX_ATTEMPTS_COPY } from '../config';
import { CHARGE_JOB_FORM, type ChargeJobInput, useTestJobForm } from '../model';
import { TestJobCard } from './test-job-card';
import { type TestJobField, TestJobFields } from './test-job-fields';

const FIELDS: readonly TestJobField<ChargeJobInput>[] = [
	{
		name: 'amountCents',
		copy: CHARGE_JOB_COPY.amountCents,
		inputMode: 'numeric',
	},
	{
		name: 'reference',
		copy: CHARGE_JOB_COPY.reference,
		placeholder: CHARGE_JOB_COPY.reference.placeholder,
	},
	{ name: 'delayMs', copy: CHARGE_JOB_COPY.delayMs, inputMode: 'numeric' },
	{ name: 'maxAttempts', copy: MAX_ATTEMPTS_COPY, inputMode: 'numeric' },
];

type ChargeJobFormProps = {
	rateLimit: RetryAfterCountdown;
};

export function ChargeJobForm({ rateLimit }: ChargeJobFormProps): JSX.Element {
	const form = useTestJobForm(CHARGE_JOB_FORM, rateLimit);

	return (
		<TestJobCard
			title={CHARGE_JOB_COPY.title}
			description={CHARGE_JOB_COPY.description}
			submitLabel={CHARGE_JOB_COPY.submit}
			form={form}
		>
			<TestJobFields
				idPrefix="charge-job"
				fields={FIELDS}
				control={form.control}
			/>
		</TestJobCard>
	);
}
