import { useForm, type UseFormSetError } from 'react-hook-form';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { applyServerFieldErrors } from './apply-server-field-errors';

type SignInValues = { email: string; password: string };
type PlaygroundValues = { type: string; skus: string };

describe('applyServerFieldErrors', () => {
	it("WHEN given a real form's setError THEN the API's messages sit on its fields", () => {
		const { result } = renderHook(() =>
			useForm<PlaygroundValues>({ defaultValues: { type: 'MOCK', skus: '' } }),
		);
		let unplaced: string[] = [];

		act(() => {
			unplaced = applyServerFieldErrors(
				result.current.setError,
				[
					'payload.skus: Too big: expected array to have <=20 items',
					'Invalid UUID',
				],
				{ 'payload.skus': 'skus' },
			);
		});

		expect(result.current.getFieldState('skus').error).toMatchObject({
			type: 'server',
			message: 'Too big: expected array to have <=20 items',
		});
		expect(unplaced).toStrictEqual(['Invalid UUID']);
	});

	it('WHEN fieldMap names a field the form lacks THEN it does not type-check', () => {
		const { result } = renderHook(() =>
			useForm<PlaygroundValues>({ defaultValues: { type: 'MOCK', skus: '' } }),
		);

		act(() => {
			applyServerFieldErrors(result.current.setError, [], {
				// @ts-expect-error -- 'skuz' is no field of the form.
				'payload.skus': 'skuz',
			});
		});

		expect(result.current.getFieldState('skus').error).toBeUndefined();
	});

	it('WHEN details name the form fields THEN each goes under its field and nothing is left over', () => {
		const setError = vi.fn<UseFormSetError<SignInValues>>();

		const unplaced = applyServerFieldErrors(setError, [
			'email: Invalid email address',
			'password: Too small: expected string to have >=8 characters',
		]);

		expect(unplaced).toStrictEqual([]);
		expect(setError.mock.calls).toStrictEqual([
			[
				'email',
				{ type: 'server', message: 'Invalid email address' },
				{ shouldFocus: true },
			],
			[
				'password',
				{
					type: 'server',
					message: 'Too small: expected string to have >=8 characters',
				},
				{ shouldFocus: false },
			],
		]);
	});

	it('WHEN fieldMap maps payload.skus to skus THEN payload.skus (and payload.skus.0) land on skus', () => {
		const setError = vi.fn<UseFormSetError<PlaygroundValues>>();

		const unplaced = applyServerFieldErrors(
			setError,
			[
				'payload.skus.0: Too big: expected string to have <=100 characters',
				'payload.skus: Too big: expected array to have <=20 items',
			],
			{ 'payload.skus': 'skus' },
		);

		expect(unplaced).toStrictEqual([]);
		expect(setError).toHaveBeenCalledExactlyOnceWith(
			'skus',
			{
				type: 'server',
				message: 'Too big: expected string to have <=100 characters',
			},
			{ shouldFocus: true },
		);
	});

	it('WHEN fieldMap is given THEN a path it does not map is handed back, not set on a phantom field', () => {
		const setError = vi.fn<UseFormSetError<PlaygroundValues>>();

		const unplaced = applyServerFieldErrors(
			setError,
			['payload.durationMs: Too big: expected number to be <=60000'],
			{ 'payload.skus': 'skus' },
		);

		expect(setError).not.toHaveBeenCalled();
		expect(unplaced).toStrictEqual([
			'payload.durationMs: Too big: expected number to be <=60000',
		]);
	});

	it('WHEN a detail has no field THEN it is handed back as a form-level message', () => {
		const setError = vi.fn<UseFormSetError<SignInValues>>();

		const unplaced = applyServerFieldErrors(setError, [
			'Unrecognized key: "extra"',
			'email: Invalid email address',
		]);

		expect(unplaced).toStrictEqual(['Unrecognized key: "extra"']);
		expect(setError).toHaveBeenCalledOnce();
	});

	it('WHEN there are no details THEN nothing is set or left over', () => {
		const setError = vi.fn<UseFormSetError<SignInValues>>();

		expect(applyServerFieldErrors(setError, undefined)).toStrictEqual([]);
		expect(applyServerFieldErrors(setError, [])).toStrictEqual([]);
		expect(setError).not.toHaveBeenCalled();
	});
});
