import { act } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { submittedJob } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { RetryDeadLettersResult } from './retry-dead-letters';
import type { SubmitJobArgs, SubmittedJob } from './submit-job';
import { useRetryDeadLetters } from './use-retry-dead-letters';
import { useSubmitJob } from './use-submit-job';

const MOCK_JOB: SubmitJobArgs = {
	idempotencyKey: '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77',
	type: 'MOCK',
	payload: { durationMs: 5000, steps: 10 },
};

afterEach(() => {
	vi.restoreAllMocks();
});

async function submit(options?: Parameters<typeof useSubmitJob>[0]) {
	const { result } = renderHookWithProviders(() => useSubmitJob(options));
	let outcome: Result<SubmittedJob> | undefined;
	await act(async () => {
		outcome = await result.current.submitJob(MOCK_JOB);
	});
	return outcome;
}

describe('useSubmitJob', () => {
	it('WHEN the same intent is sent twice THEN both carry the one key and the replay is a success (X-IDEM-01, X-IDEM-02)', async () => {
		const error = vi.spyOn(toast, 'error');
		const first = submittedJob();
		const keys: (string | null)[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, ({ request }) => {
				keys.push(request.headers.get('Idempotency-Key'));
				return ok(keys.length === 1 ? first : { ...first, replayed: true }, {
					status: 202,
				});
			}),
		);
		const { result } = renderHookWithProviders(() => useSubmitJob());

		const outcomes: Result<SubmittedJob>[] = [];
		await act(async () => {
			outcomes.push(await result.current.submitJob(MOCK_JOB));
			outcomes.push(await result.current.submitJob(MOCK_JOB));
		});

		expect(keys).toStrictEqual([
			MOCK_JOB.idempotencyKey,
			MOCK_JOB.idempotencyKey,
		]);
		expect(outcomes).toStrictEqual([
			{ ok: true, data: first },
			{ ok: true, data: { ...first, replayed: true } },
		]);
		expect(error).not.toHaveBeenCalled();
	});

	it('WHEN the caller handles the failure code THEN no toast, and the Result carries the error', async () => {
		const error = vi.spyOn(toast, 'error');
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, () =>
				fail(429, 'TOO_MANY_UNFINISHED_JOBS', 'You have 100 unfinished jobs'),
			),
		);

		const outcome = await submit({
			handledCodes: ['TOO_MANY_UNFINISHED_JOBS'],
		});

		expect(outcome).toMatchObject({
			ok: false,
			error: { status: 429, code: 'TOO_MANY_UNFINISHED_JOBS', isCap: true },
		});
		expect(error).not.toHaveBeenCalled();
	});

	it("WHEN the failure code isn't handled THEN one toast with the code's copy", async () => {
		const error = vi.spyOn(toast, 'error');
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, () =>
				fail(422, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency key reused'),
			),
		);

		const outcome = await submit();

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'IDEMPOTENCY_KEY_REUSED' },
		});
		expect(error).toHaveBeenCalledTimes(1);
	});
});

describe('useRetryDeadLetters', () => {
	it('WHEN a re-drive answers THEN the Result holds redriven and remaining', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, () =>
				ok({ redriven: 500, remaining: 42 }, { status: 202 }),
			),
		);
		const { result } = renderHookWithProviders(() => useRetryDeadLetters());

		let outcome: Result<RetryDeadLettersResult> | undefined;
		await act(async () => {
			outcome = await result.current.retryDeadLetters({
				errorCode: 'ATTEMPTS_EXHAUSTED',
				limit: 500,
			});
		});

		expect(outcome).toStrictEqual({
			ok: true,
			data: { redriven: 500, remaining: 42 },
		});
	});
});
