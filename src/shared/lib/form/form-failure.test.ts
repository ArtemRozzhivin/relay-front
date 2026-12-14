import type { UseFormSetError } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import { applyRateLimitFailure, applyValidationFailure } from './form-failure';

type Values = { email: string; skus: string };

const REFUSED = "Some fields aren't valid.";

describe('applyValidationFailure', () => {
	it('WHEN every detail names a field THEN each goes under it and the form shows no line', () => {
		const setError = vi.fn<UseFormSetError<Values>>();

		const line = applyValidationFailure(setError, {
			message: REFUSED,
			details: ['email: Invalid email address'],
		});

		expect(line).toBeNull();
		expect(setError).toHaveBeenCalledExactlyOnceWith('email', {
			type: 'server',
			message: 'Invalid email address',
		});
	});

	it('WHEN some details name no field of the form THEN the form shows them, joined', () => {
		const setError = vi.fn<UseFormSetError<Values>>();

		const line = applyValidationFailure(
			setError,
			{
				message: REFUSED,
				details: [
					'Unrecognized key: "extra"',
					'payload.skus: Too big',
					'role: Not allowed',
				],
			},
			{ 'payload.skus': 'skus' },
		);

		expect(line).toBe('Unrecognized key: "extra" role: Not allowed');
		expect(setError).toHaveBeenCalledExactlyOnceWith('skus', {
			type: 'server',
			message: 'Too big',
		});
	});

	it("WHEN the answer has no details THEN the form shows the error's message", () => {
		const setError = vi.fn<UseFormSetError<Values>>();

		expect(
			applyValidationFailure(setError, { message: REFUSED, details: [] }),
		).toBe(REFUSED);
		expect(setError).not.toHaveBeenCalled();
	});
});

describe('applyRateLimitFailure', () => {
	const SHORTLY = 'Too many requests — try again shortly.';

	it('WHEN Retry-After gives a wait THEN the wait starts and the form shows no line', () => {
		const startWait = vi.fn<(seconds: number) => void>();

		expect(
			applyRateLimitFailure(
				{ message: SHORTLY, retryAfterSeconds: 30 },
				startWait,
			),
		).toBeNull();
		expect(startWait).toHaveBeenCalledExactlyOnceWith(30);
	});

	it.each([null, 0])(
		"WHEN Retry-After is %s THEN no wait starts and the form shows the error's message",
		(retryAfterSeconds) => {
			const startWait = vi.fn<(seconds: number) => void>();

			expect(
				applyRateLimitFailure(
					{ message: SHORTLY, retryAfterSeconds },
					startWait,
				),
			).toBe(SHORTLY);
			expect(startWait).not.toHaveBeenCalled();
		},
	);
});
