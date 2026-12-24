import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { Job } from './job';
import { useCancelJob } from './use-cancel-job';
import { useJob } from './use-job';
import { useRetryJob } from './use-retry-job';

function answerJob(answer: Job) {
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(answer.id)}`, ({ request }) => {
			reads.push(request.url);
			return ok(answer);
		}),
	);
	return reads;
}

describe('useJob', () => {
	it('WHEN the job loads THEN it is returned as is (JOB-01)', async () => {
		const done = job({ type: 'ai.enrich', status: 'SUCCEEDED' });
		answerJob(done);

		const { result } = renderHookWithProviders(() => useJob(done.id));

		expect(result.current.isLoading).toBe(true);
		await waitFor(() => expect(result.current.job).toStrictEqual(done));
		expect(result.current.isLoading).toBe(false);
		expect(result.current.error).toBeNull();
	});

	it('WHEN the id is null THEN no request is sent and refetch does nothing', async () => {
		const { result } = renderHookWithProviders(() => useJob(null));

		act(() => result.current.refetch());
		await new Promise((done) => setTimeout(done, 50));

		expect(result.current).toMatchObject({
			job: undefined,
			isLoading: false,
			error: null,
		});
	});

	it("WHEN the job doesn't exist THEN error is JOB_NOT_FOUND", async () => {
		const id = crypto.randomUUID();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(id)}`, () =>
				fail(404, 'JOB_NOT_FOUND', 'Job not found'),
			),
		);

		const { result } = renderHookWithProviders(() => useJob(id));

		await waitFor(() =>
			expect(result.current.error).toMatchObject({
				status: 404,
				code: 'JOB_NOT_FOUND',
			}),
		);
		expect(result.current.job).toBeUndefined();
	});

	it.each([
		[false, 0],
		[true, 1],
	])(
		'WHEN the job is already cached and refetchOnMountOrArgChange is %s THEN mounting it again sends %i more reads',
		async (refetchOnMountOrArgChange, expected) => {
			const running = job({ status: 'RUNNING' });
			const reads = answerJob(running);
			const first = renderHookWithProviders(() => useJob(running.id));
			await waitFor(() =>
				expect(first.result.current.job).toStrictEqual(running),
			);
			first.unmount();

			const { result } = renderHookWithProviders(
				() => useJob(running.id, { refetchOnMountOrArgChange }),
				{ store: first.store },
			);
			await new Promise((done) => setTimeout(done, 50));

			expect(result.current.job).toStrictEqual(running);
			expect(reads).toHaveLength(1 + expected);
		},
	);

	it('WHEN the id changes THEN the previous job is not returned for the new id', async () => {
		const [first, second] = [job(), job({ status: 'RUNNING' })];
		answerJob(first);
		answerJob(second);
		const { result, rerender } = renderHookWithProviders(
			({ id }: { id: string }) => useJob(id),
			{ initialProps: { id: first.id } },
		);
		await waitFor(() => expect(result.current.job).toStrictEqual(first));

		rerender({ id: second.id });

		expect(result.current.job).toBeUndefined();
		expect(result.current.isLoading).toBe(true);
		await waitFor(() => expect(result.current.job).toStrictEqual(second));
	});

	it('WHEN a cancel succeeds THEN useJob shows the answer without another GET (X-STATE-04)', async () => {
		const running = job({ status: 'RUNNING' });
		const answer: Job = {
			...running,
			cancelRequested: true,
			updatedAt: '2026-12-01T09:00:03.000Z',
		};
		const reads = answerJob(running);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CANCEL(running.id)}`, () =>
				ok(answer, { status: 202 }),
			),
		);
		const { result } = renderHookWithProviders(() => ({
			details: useJob(running.id),
			cancel: useCancelJob(),
		}));
		await waitFor(() =>
			expect(result.current.details.job).toStrictEqual(running),
		);

		let outcome: Awaited<ReturnType<typeof result.current.cancel.cancelJob>>;
		await act(async () => {
			outcome = await result.current.cancel.cancelJob(running.id);
		});

		expect(outcome!).toStrictEqual({ ok: true, data: answer });
		await waitFor(() =>
			expect(result.current.details.job?.cancelRequested).toBe(true),
		);
		expect(reads).toHaveLength(1);
	});

	it('WHEN a retry succeeds THEN useJob shows the queued job without another GET (JOB-08)', async () => {
		const dead = job({ status: 'DEAD_LETTERED' });
		const answer = job({
			id: dead.id,
			status: 'QUEUED',
			createdAt: dead.createdAt,
			updatedAt: '2026-12-01T09:10:00.000Z',
		});
		const reads = answerJob(dead);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.RETRY(dead.id)}`, () =>
				ok(answer, { status: 202 }),
			),
		);
		const { result } = renderHookWithProviders(() => ({
			details: useJob(dead.id),
			retry: useRetryJob(),
		}));
		await waitFor(() => expect(result.current.details.job).toStrictEqual(dead));

		await act(async () => {
			await result.current.retry.retryJob({ id: dead.id });
		});

		await waitFor(() =>
			expect(result.current.details.job).toStrictEqual(answer),
		);
		expect(reads).toHaveLength(1);
	});
});
