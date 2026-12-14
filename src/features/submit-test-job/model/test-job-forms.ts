import {
	chargeJobDefaultValues,
	type ChargeJobInput,
	chargeJobSchema,
	type ChargeJobValues,
	mockJobDefaultValues,
	type MockJobInput,
	mockJobSchema,
	type MockJobValues,
} from './submit-test-job.schema';
import type { TestJobFormOptions } from './use-test-job-form';

export const MOCK_JOB_FORM: TestJobFormOptions<MockJobInput, MockJobValues> = {
	schema: mockJobSchema,
	defaultValues: mockJobDefaultValues,
	serverFields: {
		'payload.durationMs': 'durationMs',
		'payload.steps': 'steps',
		'payload.failureRate': 'failureRate',
		maxAttempts: 'maxAttempts',
	},
	toRequest: ({ durationMs, steps, failureRate, maxAttempts }) => ({
		type: 'MOCK',
		payload: { durationMs, steps, failureRate },
		maxAttempts,
	}),
};

export const CHARGE_JOB_FORM: TestJobFormOptions<
	ChargeJobInput,
	ChargeJobValues
> = {
	schema: chargeJobSchema,
	defaultValues: chargeJobDefaultValues,
	serverFields: {
		'payload.amountCents': 'amountCents',
		'payload.reference': 'reference',
		'payload.delayMs': 'delayMs',
		maxAttempts: 'maxAttempts',
	},
	toRequest: ({ amountCents, reference, delayMs, maxAttempts }) => ({
		type: 'CHARGE',
		payload: { amountCents, reference, delayMs },
		maxAttempts,
	}),
};
