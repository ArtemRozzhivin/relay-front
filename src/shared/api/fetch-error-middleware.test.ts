import type { MiddlewareAPI } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NETWORK_ERROR_MESSAGE } from '@/shared/config';

import { fetchErrorToastMiddleware } from './fetch-error-middleware';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock('@/shared/ui', () => ({ toast: { error: toastError } }));

const storeApi = {
	dispatch: vi.fn(),
	getState: vi.fn(),
} as unknown as MiddlewareAPI;

function run(action: unknown) {
	const next = vi.fn((passed: unknown) => passed);
	const returned = fetchErrorToastMiddleware(storeApi)(next)(action);
	return { next, returned };
}

const NETWORK_FAILURE = {
	status: 'FETCH_ERROR',
	error: 'TypeError: Failed to fetch',
	requestId: null,
	retryAfterSeconds: null,
};

const API_FAILURE = {
	status: 409,
	data: {
		success: false,
		error: { code: 'JOB_ALREADY_FINISHED', message: 'Job already finished' },
		requestId: 'a71c09f4-5b7e-4f7a-9d1e-2c3b4a5d6e7f',
	},
	requestId: 'a71c09f4-5b7e-4f7a-9d1e-2c3b4a5d6e7f',
	retryAfterSeconds: null,
};

beforeEach(() => {
	toastError.mockClear();
});

describe('fetchErrorToastMiddleware', () => {
	it('WHEN a mutation is rejected with no answer THEN one network toast, and the action goes on', () => {
		const action = {
			type: 'api/executeMutation/rejected',
			payload: NETWORK_FAILURE,
		};

		const { next, returned } = run(action);

		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: 'relay-network-error',
		});
		expect(next).toHaveBeenCalledWith(action);
		expect(returned).toBe(action);
	});

	it('WHEN a mutation is rejected with an API error THEN no toast (the entity hook words it)', () => {
		run({ type: 'api/executeMutation/rejected', payload: API_FAILURE });

		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN a query gets no answer THEN no toast (its ErrorState shows the copy inline)', () => {
		run({ type: 'api/executeQuery/rejected', payload: NETWORK_FAILURE });

		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN any other action passes THEN it is forwarded untouched', () => {
		const { next } = run({ type: 'session/sessionEnded' });

		expect(next).toHaveBeenCalledOnce();
		expect(toastError).not.toHaveBeenCalled();
	});
});
