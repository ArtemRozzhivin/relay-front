import * as z from 'zod';

import {
	CHARGE_JOB_COPY,
	MAX_ATTEMPTS_COPY,
	MOCK_JOB_COPY,
	TEST_JOB_LIMITS,
} from '../config';
import { numberInput } from '../lib';

const maxAttempts = numberInput({
	...TEST_JOB_LIMITS.maxAttempts,
	integer: true,
	message: MAX_ATTEMPTS_COPY.invalid,
});

export const mockJobSchema = z.object({
	durationMs: numberInput({
		...TEST_JOB_LIMITS.durationMs,
		integer: true,
		message: MOCK_JOB_COPY.durationMs.invalid,
	}),
	steps: numberInput({
		...TEST_JOB_LIMITS.steps,
		integer: true,
		message: MOCK_JOB_COPY.steps.invalid,
	}),
	failureRate: numberInput({
		...TEST_JOB_LIMITS.failureRate,
		integer: false,
		message: MOCK_JOB_COPY.failureRate.invalid,
	}),
	maxAttempts,
});

export type MockJobInput = z.input<typeof mockJobSchema>;

export type MockJobValues = z.output<typeof mockJobSchema>;

export const mockJobDefaultValues: MockJobInput = {
	durationMs: '5000',
	steps: '10',
	failureRate: '0',
	maxAttempts: '5',
};

export const chargeJobSchema = z.object({
	amountCents: numberInput({
		...TEST_JOB_LIMITS.amountCents,
		integer: true,
		message: CHARGE_JOB_COPY.amountCents.invalid,
	}),
	reference: z
		.string()
		.trim()
		.min(TEST_JOB_LIMITS.reference.min, CHARGE_JOB_COPY.reference.required)
		.max(TEST_JOB_LIMITS.reference.max, CHARGE_JOB_COPY.reference.tooLong),
	delayMs: numberInput({
		...TEST_JOB_LIMITS.delayMs,
		integer: true,
		message: CHARGE_JOB_COPY.delayMs.invalid,
	}),
	maxAttempts,
});

export type ChargeJobInput = z.input<typeof chargeJobSchema>;

export type ChargeJobValues = z.output<typeof chargeJobSchema>;

export const chargeJobDefaultValues: ChargeJobInput = {
	amountCents: '1999',
	reference: '',
	delayMs: '0',
	maxAttempts: '5',
};
