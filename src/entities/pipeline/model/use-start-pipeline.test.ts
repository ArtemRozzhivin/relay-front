import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES, NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { toast } from '@/shared/ui';

import { settle } from '@/__tests__/async';
import { fakeUuid, startedPipeline, uploadSlip } from '@/__tests__/fixtures';
import { inSequence } from '@/__tests__/sequence';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import type { StartedPipeline } from './start-pipeline';
import { useGetPipeline } from './use-get-pipeline';
import { useStartPipeline } from './use-start-pipeline';

type SentRequest = {
	idempotencyKey: string | null;
	contentType: string | null;
	body: unknown;
};

let jobListLoads = 0;

const jobListProbe = api.injectEndpoints({
	endpoints: (build) => ({
		startPipelineTestJobList: build.query<number, void>({
			queryFn: () => ({ data: (jobListLoads += 1) }),
			providesTags: [{ type: 'Job', id: 'LIST' }],
		}),
	}),
});

function answerStart(...answers: StartedPipeline[]): SentRequest[] {
	const sent: SentRequest[] = [];
	const next = inSequence(answers);
	server.use(
		http.post(
			`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`,
			async ({ request }) => {
				sent.push({
					idempotencyKey: request.headers.get('Idempotency-Key'),
					contentType: request.headers.get('Content-Type'),
					body: await request.json(),
				});
				return ok(next(), {
					status: 202,
				});
			},
		),
	);
	return sent;
}

function withoutReplayed({ replayed: _replayed, ...rest }: StartedPipeline) {
	return rest;
}

function renderStart(handledCodes?: readonly string[]) {
	return renderHookWithProviders(() => useStartPipeline({ handledCodes }), {
		preloadedState: signedInState(),
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('useStartPipeline', () => {
	it('WHEN started THEN it POSTs /pipelines with the caller’s key as Idempotency-Key and only { key } as the JSON body', async () => {
		const { key } = uploadSlip();
		const idempotencyKey = fakeUuid();
		const sent = answerStart(startedPipeline());
		const { result } = renderStart();

		await act(() => result.current.startPipeline({ key, idempotencyKey }));

		expect(sent).toStrictEqual([
			{ idempotencyKey, contentType: 'application/json', body: { key } },
		]);
	});

	it('WHEN the same start is sent again THEN it carries the same key, and the 202 replayed: true answer is a success', async () => {
		const { key } = uploadSlip();
		const idempotencyKey = fakeUuid();
		const first = startedPipeline({ replayed: false });
		const replay: StartedPipeline = {
			...first,
			jobs: { 'import.csv': { RUNNING: 1 } },
			replayed: true,
		};
		const sent = answerStart(first, replay);
		const toastError = vi.spyOn(toast, 'error');
		const { result } = renderStart();

		await act(() => result.current.startPipeline({ key, idempotencyKey }));
		const again = await act(() =>
			result.current.startPipeline({ key, idempotencyKey }),
		);

		expect(sent.map((request) => request.idempotencyKey)).toStrictEqual([
			idempotencyKey,
			idempotencyKey,
		]);
		expect(again).toStrictEqual({ ok: true, data: replay });
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the start succeeds THEN getPipeline holds the answer, without replayed, and no GET is sent', async () => {
		const started = startedPipeline();
		answerStart(started);
		const { result, store } = renderStart();

		await act(() =>
			result.current.startPipeline({
				key: uploadSlip().key,
				idempotencyKey: fakeUuid(),
			}),
		);
		const { result: read } = renderHookWithProviders(
			() => useGetPipeline(started.id),
			{ store },
		);

		expect(read.current.pipeline).toStrictEqual(withoutReplayed(started));
		expect(read.current.isLoading).toBe(false);
	});

	it('WHEN a replay answers the current state THEN getPipeline is overwritten with it', async () => {
		const first = startedPipeline();
		const replay: StartedPipeline = {
			...first,
			jobs: { 'import.csv': { SUCCEEDED: 1 }, 'ai.enrich': { QUEUED: 3 } },
			replayed: true,
		};
		answerStart(first, replay);
		const args = { key: uploadSlip().key, idempotencyKey: fakeUuid() };
		const { result, store } = renderStart();

		await act(() => result.current.startPipeline(args));
		await act(() => result.current.startPipeline(args));
		const { result: read } = renderHookWithProviders(
			() => useGetPipeline(first.id),
			{ store },
		);

		expect(read.current.pipeline).toStrictEqual(withoutReplayed(replay));
	});

	it('WHEN the start succeeds THEN a mounted jobs list refetches', async () => {
		answerStart(startedPipeline());
		const { result, store } = renderStart();
		const { result: list } = renderHookWithProviders(
			() => jobListProbe.useStartPipelineTestJobListQuery(),
			{ store },
		);
		await waitFor(() => expect(list.current.isSuccess).toBe(true));
		const before = list.current.data;

		await act(() =>
			result.current.startPipeline({
				key: uploadSlip().key,
				idempotencyKey: fakeUuid(),
			}),
		);

		await waitFor(() => expect(list.current.data).toBe(Number(before) + 1));
	});

	async function jobListLoadsAfterAStart(answer: () => Response) {
		server.use(http.post(`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`, answer));
		const { result, store } = renderStart();
		const { result: list } = renderHookWithProviders(
			() => jobListProbe.useStartPipelineTestJobListQuery(),
			{ store },
		);
		await waitFor(() => expect(list.current.isSuccess).toBe(true));
		const before = Number(list.current.data);

		await act(() =>
			result.current.startPipeline({
				key: uploadSlip().key,
				idempotencyKey: fakeUuid(),
			}),
		);
		await settle();

		return Number(list.current.data) - before;
	}

	it('WHEN the API refuses with TOO_MANY_RUNNING_PIPELINES THEN a mounted jobs list refetches, to find the running pipeline', async () => {
		const loads = await jobListLoadsAfterAStart(() =>
			fail(429, 'TOO_MANY_RUNNING_PIPELINES', 'A pipeline is running'),
		);

		expect(loads).toBe(1);
	});

	it.each([
		[
			'UPLOAD_NOT_FOUND',
			() => fail(422, 'UPLOAD_NOT_FOUND', 'Upload not found'),
		],
		['no answer', () => HttpResponse.error()],
	])(
		'WHEN the start is refused with %s THEN no jobs list refetches',
		async (_case, answer) => {
			const loads = await jobListLoadsAfterAStart(answer);

			expect(loads).toBe(0);
		},
	);

	it('WHEN the API refuses with TOO_MANY_RUNNING_PIPELINES THEN it returns the error and toasts the cap copy', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`, () =>
				fail(429, 'TOO_MANY_RUNNING_PIPELINES', 'A pipeline is running'),
			),
		);
		const toastError = vi.spyOn(toast, 'error');
		const { result } = renderStart();

		const outcome = await act(() =>
			result.current.startPipeline({
				key: uploadSlip().key,
				idempotencyKey: fakeUuid(),
			}),
		);

		expect(outcome).toMatchObject({
			ok: false,
			error: { status: 429, code: 'TOO_MANY_RUNNING_PIPELINES' },
		});
		expect(toastError).toHaveBeenCalledExactlyOnceWith(
			'A pipeline is already running. Wait for it to finish.',
		);
	});

	it('WHEN the caller handles the code THEN it returns the error without a toast', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`, () =>
				fail(422, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency key reused'),
			),
		);
		const toastError = vi.spyOn(toast, 'error');
		const { result } = renderStart(['IDEMPOTENCY_KEY_REUSED']);

		const outcome = await act(() =>
			result.current.startPipeline({
				key: uploadSlip().key,
				idempotencyKey: fakeUuid(),
			}),
		);

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'IDEMPOTENCY_KEY_REUSED' },
		});
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the request gets no answer THEN it returns a network error and only the shared network toast shows', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`, () =>
				HttpResponse.error(),
			),
		);
		const toastError = vi.spyOn(toast, 'error');
		const { result } = renderStart();

		const outcome = await act(() =>
			result.current.startPipeline({
				key: uploadSlip().key,
				idempotencyKey: fakeUuid(),
			}),
		);

		expect(outcome).toMatchObject({ ok: false, error: { kind: 'network' } });
		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: 'relay-network-error',
		});
	});
});
