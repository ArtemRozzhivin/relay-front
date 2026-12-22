import { useState } from 'react';
import { configureStore, SHOULD_AUTOBATCH } from '@reduxjs/toolkit';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { parseAsString, useQueryState } from 'nuqs';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import {
	type AdminApiKey,
	type ApiKey,
	type CreatedApiKey,
} from '@/entities/api-key';
import {
	DEAD_LETTER_ERROR_CODES,
	FINAL_JOB_STATUSES,
	type Job,
	type JobOfType,
	type JobUpdatedEvent,
	type SubmittedJob,
} from '@/entities/job';
import { type Pipeline, type StartedPipeline } from '@/entities/pipeline';
import { type Product } from '@/entities/product';
import { selectViewer, type Viewer } from '@/entities/session';
import { type UploadSlip } from '@/entities/upload';

import {
	api,
	createRelaySocket,
	getAccessToken,
	getRelayError,
	refreshSession,
	setAccessToken,
	withSessionLock,
} from '@/shared/api';
import {
	apiUrl,
	appUrl,
	assertNoUnhandledRequests,
	fail,
	ok,
	page,
	pageWithTotal,
	server,
	sessionUrl,
	takeUnhandledRequests,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES, SESSION_ROUTES } from '@/shared/config';
import type { ApiSuccessResponse, Page, SignedIn } from '@/shared/types';
import { Button, useModal } from '@/shared/ui';

import { deferred, waitForCountdown } from '@/__tests__/async';

import {
	adminApiKey,
	apiKey,
	createdApiKey,
	fakeAccessToken,
	job,
	jobError,
	jobInEachStatus,
	jobOfEachType,
	jobUpdatedEvent,
	pipeline,
	product,
	signedInAnswer,
	startedPipeline,
	submittedJob,
	uploadSlip,
	viewer,
} from './fixtures';
import { lastFakeSocket } from './mocks/socket-io-client';
import {
	FakeLockManager,
	installFakeLocks,
	installNodeFormData,
	removeLocks,
	renderHookWithProviders,
	renderWithProviders,
	signedInState,
} from './test-utils';

vi.mock('socket.io-client', () => import('./mocks/socket-io-client'));

const probeApi = api.injectEndpoints({
	endpoints: (build) => ({
		harnessJobs: build.query<Page<Job>, void>({
			query: () => API_ROUTES.JOBS.LIST,
			transformResponse: (response: ApiSuccessResponse<Page<Job>>) =>
				response.data,
		}),
	}),
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('MSW envelope helpers through the real base query (jsdom)', () => {
	it('WHEN a handler answers ok(page(...)) THEN a query hook gets the page through the real base query', async () => {
		const queued = job();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () =>
				ok(page([queued], 'next-cursor')),
			),
		);

		const { result } = renderHookWithProviders(() =>
			probeApi.useHarnessJobsQuery(),
		);

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data).toStrictEqual({
			items: [queued],
			nextCursor: 'next-cursor',
		});
	});

	it('WHEN a token is held THEN the request carries it as a Bearer', async () => {
		const token = fakeAccessToken();
		setAccessToken(token);
		let authorization: string | null = null;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				authorization = request.headers.get('Authorization');
				return ok(page([]));
			}),
		);

		const { result } = renderHookWithProviders(() =>
			probeApi.useHarnessJobsQuery(),
		);

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(authorization).toBe(`Bearer ${token}`);
	});

	it('WHEN a handler answers fail(...) THEN getRelayError reads its code, message, details, requestId and Retry-After', async () => {
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					details: ['limit: too high'],
					headers: { 'Retry-After': '30' },
				}),
			),
		);

		const { result } = renderHookWithProviders(() =>
			probeApi.useHarnessJobsQuery(),
		);

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(getRelayError(result.current.error)).toMatchObject({
			kind: 'api',
			status: 429,
			code: 'TOO_MANY_REQUESTS',
			details: ['limit: too high'],
			requestId: TEST_REQUEST_ID,
			retryAfterSeconds: 30,
		});
	});

	it('WHEN ok() answers THEN the body is the envelope and X-Request-Id repeats its requestId', async () => {
		const response = ok({ id: 'x' }, { status: 202, requestId: 'req-1' });

		expect(response.status).toBe(202);
		expect(response.headers.get('X-Request-Id')).toBe('req-1');
		await expect(response.json()).resolves.toStrictEqual({
			success: true,
			data: { id: 'x' },
			requestId: 'req-1',
		});
	});

	it('WHEN pageWithTotal gets a next cursor and no total THEN it does not type-check, and a lone page counts its own items', () => {
		const neverRuns = () =>
			// @ts-expect-error -- a page among several carries the whole count, which only the test knows.
			pageWithTotal([product()], 'cursor-2');

		expect(neverRuns).toBeTypeOf('function');
		expect(pageWithTotal([product()], 'cursor-2', 40).total).toBe(40);
		expect(pageWithTotal([product(), product()])).toMatchObject({
			nextCursor: null,
			total: 2,
		});
	});

	it('WHEN fail() is given requestId null THEN neither the body nor the headers carry one', async () => {
		const response = fail(500, 'INTERNAL_ERROR', 'Internal server error', {
			requestId: null,
		});

		expect(response.headers.has('X-Request-Id')).toBe(false);
		await expect(response.json()).resolves.toStrictEqual({
			success: false,
			error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
		});
	});

	it("WHEN no test handler is set THEN the defaults answer the account's lists empty, on the app's base URL (T0-14)", async () => {
		const answers = await Promise.all(
			[
				API_ROUTES.JOBS.LIST,
				API_ROUTES.JOBS.DEAD_LETTERS,
				API_ROUTES.PRODUCTS.LIST,
				API_ROUTES.API_KEYS.LIST,
			].map(async (route) => (await fetch(`${apiUrl}${route}`)).json()),
		);

		expect(apiUrl).toBe('http://localhost:3000');
		expect(answers).toStrictEqual([
			{ success: true, data: page([]), requestId: TEST_REQUEST_ID },
			{ success: true, data: page([]), requestId: TEST_REQUEST_ID },
			{ success: true, data: pageWithTotal([]), requestId: TEST_REQUEST_ID },
			{ success: true, data: [], requestId: TEST_REQUEST_ID },
		]);
	});

	it('WHEN no test handler is set THEN the dead-letter counts answer none of each reason, settled 8 s before now', async () => {
		const before = Date.now();

		const { data } = await (
			await fetch(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`)
		).json();

		expect(data).toStrictEqual({
			total: 0,
			byErrorCode: {
				TERMINAL_FAILURE: 0,
				ATTEMPTS_EXHAUSTED: 0,
				DELIVERY_ABANDONED: 0,
			},
			settledBefore: expect.any(String),
		});
		const settled = Date.parse(data.settledBefore);
		expect(settled).toBeGreaterThanOrEqual(before - 8_000);
		expect(settled).toBeLessThanOrEqual(Date.now() - 8_000);
	});

	it('WHEN a session route is mocked at sessionUrl THEN a relative fetch from the page reaches it', async () => {
		const answer = signedInAnswer();
		server.use(
			http.post(`${sessionUrl}${SESSION_ROUTES.REFRESH}`, () =>
				HttpResponse.json(answer),
			),
		);

		const response = await fetch(SESSION_ROUTES.REFRESH, { method: 'POST' });

		expect(sessionUrl).toBe(appUrl);
		await expect(response.json()).resolves.toStrictEqual(answer);
	});
});

describe('the Request signal bridge (jsdom)', () => {
	it("WHEN a Request gets jsdom's AbortSignal THEN it is accepted and aborts with it", () => {
		const controller = new AbortController();
		const request = new Request(`${apiUrl}${API_ROUTES.JOBS.LIST}`, {
			signal: controller.signal,
		});

		expect(request.signal.aborted).toBe(false);
		controller.abort('stop');
		expect(request.signal.aborted).toBe(true);
		expect(request.signal.reason).toBe('stop');
	});

	it("WHEN a plain fetch carries jsdom's signal THEN MSW answers it", async () => {
		const response = await fetch(`${apiUrl}${API_ROUTES.JOBS.LIST}`, {
			signal: new AbortController().signal,
		});

		expect(response.status).toBe(200);
	});

	it('WHEN the signal aborts mid-request THEN the fetch rejects as aborted', async () => {
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async () => {
				await delay('infinite');
				return ok(page([]));
			}),
		);
		const controller = new AbortController();

		const pending = fetch(`${apiUrl}${API_ROUTES.JOBS.LIST}`, {
			signal: controller.signal,
		});
		controller.abort();

		await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
	});

	it('WHEN refreshSession() runs under jsdom THEN its timed fetch, the lock fake and the relative URL all work', async () => {
		const answer = signedInAnswer();
		server.use(
			http.post(`${sessionUrl}${SESSION_ROUTES.REFRESH}`, () =>
				HttpResponse.json(answer),
			),
		);

		await expect(refreshSession()).resolves.toStrictEqual(answer);
		expect(getAccessToken()).toBe(answer.accessToken);
	});
});

describe('renderWithProviders', () => {
	function StatusFilter() {
		const [status, setStatus] = useQueryState('status', parseAsString);

		return (
			<div>
				<p>Status: {status ?? 'any'}</p>
				<Button onClick={() => setStatus('SUCCEEDED')}>Show done</Button>
			</div>
		);
	}

	it('WHEN searchParams are given THEN nuqs reads them in the component', () => {
		renderWithProviders(<StatusFilter />, { searchParams: '?status=RUNNING' });

		expect(screen.getByText('Status: RUNNING')).toBeInTheDocument();
	});

	it('WHEN the component writes a param THEN onUrlUpdate sees it and the component reads it back', async () => {
		const onUrlUpdate = vi.fn();
		const user = userEvent.setup();
		renderWithProviders(<StatusFilter />, { onUrlUpdate });

		await user.click(screen.getByRole('button', { name: 'Show done' }));

		expect(await screen.findByText('Status: SUCCEEDED')).toBeInTheDocument();
		expect(onUrlUpdate).toHaveBeenCalled();
		expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe(
			'?status=SUCCEEDED',
		);
	});

	function CancelJob() {
		const { openModal } = useModal();
		const [opened, setOpened] = useState(false);

		return (
			<Button
				onClick={() => {
					setOpened(true);
					openModal({
						title: 'Cancel job?',
						children: <p>It stops at a safe point.</p>,
					});
				}}
			>
				{opened ? 'Opened' : 'Cancel job'}
			</Button>
		);
	}

	it('WHEN withModal is set THEN useModal opens a dialog that renders', async () => {
		const user = userEvent.setup();
		renderWithProviders(<CancelJob />, { withModal: true });

		await user.click(screen.getByRole('button', { name: 'Cancel job' }));

		const dialog = await screen.findByRole('dialog', { name: 'Cancel job?' });
		expect(dialog).toHaveTextContent('It stops at a safe point.');
	});

	it('WHEN signedInState() is preloaded THEN the store starts signed in with the viewer', () => {
		const operator = viewer({ role: 'ADMIN' });
		const { store } = renderWithProviders(<p>Overview</p>, {
			preloadedState: signedInState(operator),
		});

		expect(store.getState().session.status).toBe('signed-in');
		expect(selectViewer(store.getState())).toStrictEqual(operator);
	});
});

describe('waitForCountdown', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN the interval starts a few milliseconds after the call THEN it resolves only once the interval exists', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		setTimeout(() => setInterval(() => {}, 250), 20);

		await waitForCountdown();

		expect(vi.getTimerCount()).toBe(1);
	});

	it("WHEN another interval already runs, as jsdom's animation frames do, THEN it still waits for the countdown's", async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		setInterval(() => {}, 1000 / 60);
		setTimeout(() => setInterval(() => {}, 250), 20);

		await waitForCountdown();

		expect(vi.getTimerCount()).toBe(2);
	});
});

describe('the navigator.locks fake', () => {
	it('WHEN a jsdom test starts THEN navigator.locks is a fresh FakeLockManager', () => {
		expect('locks' in navigator).toBe(true);
		expect(navigator.locks).toBeInstanceOf(FakeLockManager);
		expect(navigator.userAgent).toContain('jsdom');
	});

	it('WHEN two holders ask for one lock THEN the second runs only after the first settles, FIFO', async () => {
		const order: string[] = [];
		const gate = deferred();

		const first = navigator.locks.request('relay-refresh', async () => {
			order.push('first:start');
			await gate.promise;
			order.push('first:end');
		});
		const second = navigator.locks.request('relay-refresh', async () => {
			order.push('second');
		});
		const third = navigator.locks.request('relay-refresh', async () => {
			order.push('third');
		});
		await new Promise((done) => setTimeout(done, 10));

		expect(order).toStrictEqual(['first:start']);
		await expect(navigator.locks.query()).resolves.toMatchObject({
			held: [{ name: 'relay-refresh', mode: 'exclusive' }],
			pending: [{ name: 'relay-refresh' }, { name: 'relay-refresh' }],
		});

		gate.resolve();
		await Promise.all([first, second, third]);
		expect(order).toStrictEqual([
			'first:start',
			'first:end',
			'second',
			'third',
		]);
	});

	it('WHEN the holder throws THEN its caller gets the rejection and the lock is released', async () => {
		const failing = navigator.locks.request('relay-refresh', async () => {
			throw new Error('logout failed');
		});
		const next = navigator.locks.request('relay-refresh', async () => 'next');

		await expect(failing).rejects.toThrow('logout failed');
		await expect(next).resolves.toBe('next');
	});

	it('WHEN ifAvailable is asked while the lock is held THEN the callback gets null at once', async () => {
		const gate = deferred();
		const holder = navigator.locks.request('relay-refresh', () => gate.promise);

		const lock = await navigator.locks.request(
			'relay-refresh',
			{ ifAvailable: true },
			async (granted) => granted,
		);

		expect(lock).toBeNull();
		gate.resolve();
		await holder;
	});

	it('WHEN withSessionLock runs THEN it goes through the fake under relay-refresh', async () => {
		const fake = installFakeLocks(new FakeLockManager());

		await expect(withSessionLock(async () => 'done')).resolves.toBe('done');
		expect(fake.requested).toStrictEqual(['relay-refresh']);
	});

	it('WHEN removeLocks() is called THEN navigator has no locks and withSessionLock falls back to the per-tab queue', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		removeLocks();

		expect('locks' in navigator).toBe(false);
		expect(navigator.locks).toBeUndefined();
		await expect(withSessionLock(async () => 'queued')).resolves.toBe('queued');
		expect(warn).toHaveBeenCalledTimes(1);
	});
});

describe('the unhandled-request guard', () => {
	it('WHEN a request reaches no handler and the code swallows the error THEN the guard throws, naming it', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);

		await fetch(`${apiUrl}/nowhere`).catch(() => undefined);

		expect(() => assertNoUnhandledRequests()).toThrow(`GET ${apiUrl}/nowhere`);
		expect(takeUnhandledRequests()).toStrictEqual([]);
	});

	it.fails(
		'WHEN a test leaves an unhandled request behind THEN the setup fails that test',
		async () => {
			vi.spyOn(console, 'error').mockImplementation(() => undefined);

			await fetch(`${apiUrl}/nowhere`).catch(() => undefined);
		},
	);
});

describe('the socket.io-client mock', () => {
	it('WHEN the real factory creates a socket THEN io() is the mock and the socket starts inactive', () => {
		createRelaySocket();
		const socket = lastFakeSocket();

		expect(socket.nsp).toBe('/events');
		expect(socket.io.uri).toBe(apiUrl);
		expect(socket.active).toBe(false);
		expect(socket.connected).toBe(false);
	});

	it('WHEN connected THEN auth runs with the current token and server events reach the socket', () => {
		const token = fakeAccessToken();
		setAccessToken(token);
		createRelaySocket();
		const socket = lastFakeSocket();
		const onConnect = vi.fn();
		const onEvent = vi.fn();
		socket.on('connect', onConnect);
		socket.on('job.updated', onEvent);

		expect(() => socket.simulateConnect()).toThrow('call socket.connect()');
		socket.connect();
		socket.simulateConnect();
		const event = jobUpdatedEvent(job({ status: 'RUNNING' }));
		socket.serverEmit('job.updated', event);

		expect(socket.handshakes).toStrictEqual([{ token }]);
		expect(onConnect).toHaveBeenCalledTimes(1);
		expect(onEvent).toHaveBeenCalledWith(event);
		expect(socket.emitted).toStrictEqual([]);
	});

	it('WHEN the Manager retries THEN reconnect_* fire on the Manager only, never on the socket', () => {
		createRelaySocket();
		const socket = lastFakeSocket();
		const onSocket = vi.fn();
		const onManager = vi.fn();
		for (const event of [
			'reconnect_attempt',
			'reconnect_error',
			'reconnect_failed',
			'reconnect',
		]) {
			socket.on(event, onSocket);
			socket.io.on(event, onManager);
		}

		socket.io.simulateReconnectAttempt(2);
		socket.io.simulateReconnectError();
		socket.io.simulateReconnectFailed();
		socket.io.simulateReconnect(2);

		expect(onSocket).not.toHaveBeenCalled();
		expect(onManager).toHaveBeenCalledTimes(4);
	});

	it('WHEN the connection drops or the handshake is refused THEN active follows socket.io-client', () => {
		createRelaySocket();
		const socket = lastFakeSocket();
		const onDisconnect = vi.fn();
		const onConnectError = vi.fn();
		socket.on('disconnect', onDisconnect);
		socket.on('connect_error', onConnectError);
		socket.connect();
		socket.simulateConnect();

		socket.simulateDisconnect();
		expect(onDisconnect).toHaveBeenLastCalledWith('transport close');
		expect(socket.active).toBe(true);

		socket.simulateTransportError();
		expect(socket.active).toBe(true);

		socket.simulateHandshakeRefused();
		expect(onConnectError).toHaveBeenLastCalledWith(new Error('unauthorized'));
		expect(socket.active).toBe(false);
	});

	it("WHEN the client disconnects THEN 'io client disconnect' fires only if it was connected, and off() empties the listeners", () => {
		createRelaySocket();
		const socket = lastFakeSocket();
		const onDisconnect = vi.fn();
		socket.on('disconnect', onDisconnect);
		socket.connect();
		socket.simulateConnect();

		socket.disconnect();
		socket.disconnect();
		socket.off();
		socket.io.off();

		expect(onDisconnect).toHaveBeenCalledExactlyOnceWith(
			'io client disconnect',
		);
		expect(socket.eventNames()).toStrictEqual([]);
		expect(socket.io.eventNames()).toStrictEqual([]);
	});
});

describe('installNodeFormData', () => {
	it("WHEN Node's FormData is installed THEN MSW sees the multipart fields in order, the file last", async () => {
		await installNodeFormData();
		const slip = uploadSlip();
		let received: string[] = [];
		server.use(
			http.post(slip.url, async ({ request }) => {
				received = [...(await request.formData()).keys()];
				return new HttpResponse(null, { status: 204 });
			}),
		);

		const form = new FormData();
		for (const [name, value] of Object.entries(slip.fields)) {
			form.append(name, value);
		}
		form.append(
			'file',
			new Blob(['sku,name\n'], { type: 'text/csv' }),
			'products.csv',
		);
		const response = await fetch(slip.url, { method: 'POST', body: form });

		expect(response.status).toBe(204);
		expect(received).toStrictEqual([...Object.keys(slip.fields), 'file']);
	});
});

describe('the fixtures', () => {
	it('WHEN built THEN each satisfies its entity type', () => {
		expectTypeOf(job()).toEqualTypeOf<JobOfType<'MOCK'>>();
		expectTypeOf(job({ type: 'import.csv' })).toEqualTypeOf<
			JobOfType<'import.csv'>
		>();
		expectTypeOf(job({ type: 'CHARGE' }).payload.amountCents).toBeNumber();
		expectTypeOf(jobOfEachType()).toEqualTypeOf<Job[]>();
		expectTypeOf(submittedJob()).toMatchTypeOf<SubmittedJob>();
		expectTypeOf(jobUpdatedEvent(job())).toEqualTypeOf<JobUpdatedEvent>();
		expectTypeOf(pipeline()).toEqualTypeOf<Pipeline>();
		expectTypeOf(startedPipeline()).toEqualTypeOf<StartedPipeline>();
		expectTypeOf(product()).toEqualTypeOf<Product>();
		expectTypeOf(apiKey()).toEqualTypeOf<ApiKey>();
		expectTypeOf(createdApiKey()).toEqualTypeOf<CreatedApiKey>();
		expectTypeOf(adminApiKey()).toEqualTypeOf<AdminApiKey>();
		expectTypeOf(uploadSlip()).toEqualTypeOf<UploadSlip>();
		expectTypeOf(viewer()).toEqualTypeOf<Viewer>();
		expectTypeOf(signedInAnswer()).toEqualTypeOf<SignedIn>();

		const samples = {
			jobs: jobOfEachType('SUCCEEDED') satisfies Job[],
			submitted: submittedJob() satisfies SubmittedJob,
			pipeline: pipeline({ status: 'COMPLETED' }) satisfies Pipeline,
			product: product() satisfies Product,
			key: createdApiKey() satisfies CreatedApiKey,
			slip: uploadSlip() satisfies UploadSlip,
		};
		expect(samples.jobs).toHaveLength(6);
	});

	it('WHEN a job is built in each status THEN its fields follow the status as the API sets them', () => {
		for (const built of jobInEachStatus()) {
			const final = (FINAL_JOB_STATUSES as readonly string[]).includes(
				built.status,
			);

			expect(built.finishedAt !== null).toBe(final);
			expect(built.result !== null).toBe(built.status === 'SUCCEEDED');
			if (built.status === 'DEAD_LETTERED') {
				expect(DEAD_LETTER_ERROR_CODES).toContain(built.error?.code);
				expect(built.attempts).toBe(built.maxAttempts);
			} else {
				expect(built.error).toBeNull();
			}
		}
	});

	it('WHEN built twice THEN ids are fresh UUIDs, never captured ones', () => {
		const uuid =
			/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
		const [first, second] = [job(), job()];

		expect(first.id).toMatch(uuid);
		expect(first.id).not.toBe(second.id);
		expect(viewer().email).toMatch(/@example\.com$/);
	});

	it('WHEN a job has a pipeline THEN its idempotency key is the pipeline’s own', () => {
		const run = pipeline();
		const batch = job({ type: 'ai.enrich', pipelineId: run.id });

		expect(batch.idempotencyKey).toBe(`pipeline:${run.id}:enrich:1`);
		expect(job({ type: 'pipeline.finalize' }).pipelineId).not.toBeNull();
	});

	it('WHEN the event is built from a retried job THEN absent fields stay absent (RT-06)', () => {
		const retried = job({
			status: 'QUEUED',
			attempts: 1,
			error: jobError('ATTEMPT_FAILED'),
		});
		const cleared = job({ status: 'QUEUED' });

		expect(jobUpdatedEvent(retried)).toHaveProperty('error');
		expect(jobUpdatedEvent(cleared)).toStrictEqual({
			id: cleared.id,
			status: 'QUEUED',
			attempts: 0,
			updatedAt: cleared.updatedAt,
		});
	});

	it('WHEN a product has no image link THEN its image is null too', () => {
		expect(product({ imageUrl: null }).image).toBeNull();
		expect(product().image).toMatchObject({ status: 'READY' });
	});
});

describe('the setup', () => {
	it('WHEN a test file loads THEN globalThis.AsyncLocalStorage is set for next/experimental/testing/server', () => {
		expect(
			(globalThis as { AsyncLocalStorage?: unknown }).AsyncLocalStorage,
		).toBeTypeOf('function');
	});

	it('WHEN a token is held in one test THEN the next test starts without it', () => {
		setAccessToken(fakeAccessToken());
		expect(getAccessToken()).not.toBeNull();
	});

	it('WHEN the previous test held a token THEN the holder is empty', () => {
		expect(getAccessToken()).toBeNull();
	});
});

describe('a store notification after the teardown', () => {
	it("WHEN RTK's fallback timer fires after Vitest has deleted jsdom's cancelAnimationFrame THEN it doesn't throw", () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
		const jsdomCancel = Object.getOwnPropertyDescriptor(
			globalThis,
			'cancelAnimationFrame',
		);
		try {
			const store = configureStore({ reducer: (state: number = 0) => state });
			store.dispatch({ type: 'batched', meta: { [SHOULD_AUTOBATCH]: true } });
			delete (globalThis as { cancelAnimationFrame?: unknown })
				.cancelAnimationFrame;

			expect(() => vi.advanceTimersByTime(100)).not.toThrow();
		} finally {
			if (jsdomCancel) {
				Object.defineProperty(globalThis, 'cancelAnimationFrame', jsdomCancel);
			}
			frame.mockRestore();
			vi.useRealTimers();
		}
	});
});
