import { describe, expect, it } from 'vitest';

import { parseValidationDetails } from './parse-validation-details';

describe('parseValidationDetails', () => {
	it('WHEN details is ["payload.skus: Too big", "Invalid UUID"] THEN one field error and one form-level error', () => {
		expect(
			parseValidationDetails(['payload.skus: Too big', 'Invalid UUID']),
		).toStrictEqual({
			fieldErrors: [{ field: 'payload.skus', message: 'Too big' }],
			formErrors: ['Invalid UUID'],
		});
	});

	it('WHEN a message holds ": " after a field path THEN only the first one splits', () => {
		expect(
			parseValidationDetails([
				'payload: Unrecognized key: "extra"',
				'payload.skus.0: Too small: expected string to have >=1 characters',
			]).fieldErrors,
		).toStrictEqual([
			{ field: 'payload', message: 'Unrecognized key: "extra"' },
			{
				field: 'payload.skus.0',
				message: 'Too small: expected string to have >=1 characters',
			},
		]);
	});

	it('WHEN the text before ": " is not a field path THEN the detail is form-level', () => {
		expect(
			parseValidationDetails([
				'Unrecognized key: "extra"',
				'At least one filter is required',
			]),
		).toStrictEqual({
			fieldErrors: [],
			formErrors: [
				'Unrecognized key: "extra"',
				'At least one filter is required',
			],
		});
	});

	it('WHEN there are no details THEN nothing to map', () => {
		expect(parseValidationDetails(undefined)).toStrictEqual({
			fieldErrors: [],
			formErrors: [],
		});
	});
});
