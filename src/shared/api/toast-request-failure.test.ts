import { afterEach, describe, expect, it, vi } from 'vitest';

import { NETWORK_ERROR_MESSAGE } from '@/shared/config';
import type { RelayError } from '@/shared/types';
import { toast } from '@/shared/ui';

import { getRelayError } from './api-error';
import { toastRequestFailure } from './toast-request-failure';

const REQUEST_ID = 'a71c09f4-5b7e-4f7a-9d1e-2c3b4a5d6e7f';

const refusal = getRelayError({
	status: 409,
	data: {
		success: false,
		error: { code: 'JOB_ALREADY_FINISHED', message: 'Job already finished' },
		requestId: REQUEST_ID,
	},
});
const noAnswer = getRelayError({ status: 'FETCH_ERROR', error: 'offline' });
const aborted = getRelayError({ name: 'AbortError', message: 'Aborted' });

afterEach(() => {
	vi.restoreAllMocks();
});

describe('toastRequestFailure', () => {
	it('WHEN the API refuses with a code the caller does not handle THEN its copy is toasted', () => {
		const error = vi.spyOn(toast, 'error');

		toastRequestFailure(refusal, { handledCodes: [] });

		expect(error).toHaveBeenCalledExactlyOnceWith(
			'This job has already finished.',
		);
	});

	it('WHEN the caller handles the code THEN nothing is toasted', () => {
		const error = vi.spyOn(toast, 'error');

		toastRequestFailure(refusal, { handledCodes: ['JOB_ALREADY_FINISHED'] });

		expect(error).not.toHaveBeenCalled();
	});

	it.each<[string, RelayError, boolean]>([
		['a mutation got no answer', noAnswer, false],
		['the session ended and aborted the request', aborted, false],
		['the session ended and aborted a lazy query', aborted, true],
	])(
		'WHEN %s THEN nothing is toasted',
		(_label, failure, toastNetworkFailure) => {
			const error = vi.spyOn(toast, 'error');

			toastRequestFailure(failure, { handledCodes: [], toastNetworkFailure });

			expect(error).not.toHaveBeenCalled();
		},
	);

	it('WHEN a lazy query got no answer THEN it toasts that itself', () => {
		const error = vi.spyOn(toast, 'error');

		toastRequestFailure(noAnswer, {
			handledCodes: [],
			toastNetworkFailure: true,
		});

		expect(error).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE);
	});
});
