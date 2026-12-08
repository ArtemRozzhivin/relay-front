'use client';

import type { JSX } from 'react';
import { Controller } from 'react-hook-form';

import type { RetryAfterCountdown } from '@/shared/lib/hooks';

import { CHARGE_JOB_COPY, MAX_ATTEMPTS_COPY } from '../config';
import { useChargeJobForm } from '../model';
import { TestJobCard } from './test-job-card';
import { TestJobInput } from './test-job-input';

const NUMBER_FIELDS = [
	{ name: 'delayMs', copy: CHARGE_JOB_COPY.delayMs },
	{ name: 'maxAttempts', copy: MAX_ATTEMPTS_COPY },
] as const;

type ChargeJobFormProps = {
	rateLimit: RetryAfterCountdown;
};

export function ChargeJobForm({ rateLimit }: ChargeJobFormProps): JSX.Element {
	const form = useChargeJobForm({ rateLimit });
	const { control, errors } = form;

	return (
		<TestJobCard
			title={CHARGE_JOB_COPY.title}
			description={CHARGE_JOB_COPY.description}
			submitLabel={CHARGE_JOB_COPY.submit}
			form={form}
			rateLimit={rateLimit}
		>
			<Controller
				name="amountCents"
				control={control}
				render={({ field }) => (
					<TestJobInput
						id="charge-job-amountCents"
						label={CHARGE_JOB_COPY.amountCents.label}
						hint={CHARGE_JOB_COPY.amountCents.hint}
						inputMode="numeric"
						error={errors.amountCents?.message}
						field={field}
					/>
				)}
			/>
			<Controller
				name="reference"
				control={control}
				render={({ field }) => (
					<TestJobInput
						id="charge-job-reference"
						label={CHARGE_JOB_COPY.reference.label}
						hint={CHARGE_JOB_COPY.reference.hint}
						placeholder={CHARGE_JOB_COPY.reference.placeholder}
						error={errors.reference?.message}
						field={field}
					/>
				)}
			/>
			{NUMBER_FIELDS.map(({ name, copy }) => (
				<Controller
					key={name}
					name={name}
					control={control}
					render={({ field }) => (
						<TestJobInput
							id={`charge-job-${name}`}
							label={copy.label}
							hint={copy.hint}
							inputMode="numeric"
							error={errors[name]?.message}
							field={field}
						/>
					)}
				/>
			))}
		</TestJobCard>
	);
}
