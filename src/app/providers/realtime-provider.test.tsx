import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type MockInstance,
	vi,
} from 'vitest';

import { type AppStore, makeStore } from '@/app/store';

import { JobDetailsPage } from '@/_pages/job-details';

import {
	getProductBatches,
	recordSentJob,
	startSending,
	stopSending,
} from '@/features/process-products/model/product-batches';

import { billingApi } from '@/entities/billing';
import {
	type Job,
	jobApi,
	type JobStatus,
	type JobUpdatedEvent,
	selectLoadedJobListPages,
} from '@/entities/job';
import { withEarlyJobEvent } from '@/entities/job/model/early-job-events';
import {
	type Pipeline,
	pipelineApi,
	selectLoadedPipelineListPages,
} from '@/entities/pipeline';
import { productApi, selectLoadedProductPages } from '@/entities/product';
import {
	initialSessionState,
	selectSession,
	signedIn,
	signedOut,
} from '@/entities/session';

import {
	api,
	getAccessToken,
	selectSocketStatus,
	setAccessToken,
	subscribeAccessToken,
	waitForRefresh,
} from '@/shared/api';
import {
	apiUrl,
	fail,
	ok,
	page,
	pageWithTotal,
	server,
	sessionUrl,
} from '@/shared/api/msw';
import {
	API_ROUTES,
	INVALIDATION_BATCH_MS,
	OFFLINE_AFTER_MS,
	REFRESH_RETRY_MS,
	SESSION_ROUTES,
	SOCKET_RETRY_MAX_MS,
	SOCKET_STABLE_AFTER_MS,
	SOCKET_UNAVAILABLE_RETRY_MS,
} from '@/shared/config';
import { formatDateTime } from '@/shared/lib';
import type { Page } from '@/shared/types';

import { settle } from '@/__tests__/async';
import {
	BILLING_STATES,
	deadLetterCounts,
	fakeAccessToken,
	fakeUuid,
	FIXTURE_TIMES,
	job,
	jobError,
	jobUpdatedEvent,
	pipeline,
	pipelineSummary,
	product,
	startedPipeline,
	uploadSlip,
	viewer,
} from '@/__tests__/fixtures';
import {
	type FakeSocket,
	fakeSockets,
	lastFakeSocket,
} from '@/__tests__/mocks/socket-io-client';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { RealtimeProvider } from './realtime-provider';

vi.mock('socket.io-client', () => import('@/__tests__/mocks/socket-io-client'));

type DispatchSpy = MockInstance<AppStore['dispatch']>;

const TOKEN = fakeAccessToken({ iat: 1_796_000_000 });
const REFRESHED_TOKEN = fakeAccessToken({ iat: 1_796_000_600 });
const THIRD_TOKEN = fakeAccessToken({ iat: 1_796_001_200 });
const OTHER_VIEWER = viewer({
	id: '3b9e7c51-0d2a-4f68-9c14-6a8e2f0b7d35',
	email: 'other@example.com',
});
const REFRESH_URL = `${sessionUrl}${SESSION_ROUTES.REFRESH}`;
const CONNECT_TYPES = ['Job', 'Pipeline', 'Product', 'Billing'];
const LATER = '2026-12-01T09:00:09.000Z';

beforeEach(() => {
	vi.useFakeTimers({
		toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'],
	});
	setAccessToken(TOKEN);
});

afterEach(() => {
	// Unmounted while the timers are still fake, so the provider clears the ones it set.
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

// The runtime is imported after sign-in: wait for that import and the start it leads to.
async function runtimeLoaded(): Promise<void> {
	await act(() => vi.dynamicImportSettled());
}

async function renderRealtime({
	store = makeStore(signedInState()),
	strict = false,
}: { store?: AppStore; strict?: boolean } = {}) {
	const dispatch: DispatchSpy = vi.spyOn(store, 'dispatch');
	const rendered = renderWithProviders(
		<RealtimeProvider>
			<p>Jobs</p>
		</RealtimeProvider>,
		{ store, reactStrictMode: strict },
	);
	await runtimeLoaded();

	return { dispatch, ...rendered };
}

const statusOf = (store: AppStore) => selectSocketStatus(store.getState());

function invalidations(dispatch: DispatchSpy): unknown[][] {
	return dispatch.mock.calls.flatMap(([action]) =>
		api.util.invalidateTags.match(action) ? [action.payload] : [],
	);
}

const isTag = (tag: unknown, type: string, id: string) =>
	typeof tag === 'object' &&
	tag !== null &&
	'type' in tag &&
	tag.type === type &&
	'id' in tag &&
	tag.id === id;

const invalidationsOf = (dispatch: DispatchSpy, type: string, id: string) =>
	invalidations(dispatch).filter((tags) =>
		tags.some((tag) => isTag(tag, type, id)),
	);

const unknownJobEvent = (
	overrides: Partial<JobUpdatedEvent> = {},
): JobUpdatedEvent =>
	jobUpdatedEvent(job({ status: 'RUNNING' }), {
		updatedAt: new Date().toISOString(),
		...overrides,
	});

function setBrowserOnline(online: boolean) {
	vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(online);
}

function answerRefresh(answer: () => Response): number[] {
	const requests: number[] = [];
	server.use(
		http.post(REFRESH_URL, () => {
			requests.push(Date.now());
			return answer();
		}),
	);
	return requests;
}

function holdRefresh(answer: () => Response): () => void {
	let release = () => {};
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	server.use(
		http.post(REFRESH_URL, async () => {
			await held;
			return answer();
		}),
	);
	return release;
}

const refreshedSession = () =>
	HttpResponse.json({ accessToken: REFRESHED_TOKEN, user: viewer() });

const refreshSignedOut = () => new HttpResponse(null, { status: 401 });

const refreshUnavailable = () => new HttpResponse(null, { status: 503 });

type PageOf<TItem> = (
	items: TItem[],
	nextCursor: string | null,
	total: number,
) => Page<TItem>;

function servePages<TItem>(
	route: string,
	pages: TItem[][],
	pageOf: PageOf<TItem> = page,
): string[] {
	const reads: string[] = [];
	const total = pages.flat().length;
	server.use(
		http.get(`${apiUrl}${route}`, ({ request }) => {
			reads.push(request.url);
			const cursor = new URL(request.url).searchParams.get('cursor');
			const index = cursor === null ? 0 : Number(cursor);
			const next = index + 1 < pages.length ? String(index + 1) : null;
			return ok(pageOf(pages[index], next, total));
		}),
	);
	return reads;
}

function loadedPages<TItem>(pages: TItem[][]) {
	return {
		pages: pages.map((items, index): Page<TItem> =>
			page(items, index + 1 < pages.length ? String(index + 1) : null),
		),
		pageParams: pages.map((_, index) => (index === 0 ? null : String(index))),
	};
}

const pagesOf = <TItem,>(count: number, make: () => TItem): TItem[][] =>
	Array.from({ length: count }, () => [make(), make()]);

async function cacheJobList(store: AppStore, pages: Job[][]) {
	await store.dispatch(
		jobApi.util.upsertQueryData('getJobs', {}, loadedPages(pages)),
	);
}

async function cacheProductList(store: AppStore, pageCount: number) {
	const pages = pagesOf(pageCount, () => product());
	const loaded = loadedPages(pages);
	const total = pages.flat().length;
	await store.dispatch(
		productApi.util.upsertQueryData(
			'getProducts',
			{},
			{
				...loaded,
				pages: loaded.pages.map((one) => ({
					...one,
					total,
					receivedAt: Date.now(),
				})),
			},
		),
	);
	return pages;
}

// A subscription stands in for a mounted list: RTK refetches it instead of dropping it.
async function mountJobList(store: AppStore, pageCount: number) {
	const pages = pagesOf(pageCount, () => job());
	const reads = servePages(API_ROUTES.JOBS.LIST, pages);
	await cacheJobList(store, pages);
	store.dispatch(jobApi.endpoints.getJobs.initiate({}));
	return reads;
}

async function mountPipelineList(store: AppStore, pageCount: number) {
	const pages = pagesOf(pageCount, () => pipeline());
	const reads = servePages(API_ROUTES.PIPELINES.LIST, pages);
	await store.dispatch(
		pipelineApi.util.upsertQueryData('getPipelines', {}, loadedPages(pages)),
	);
	store.dispatch(pipelineApi.endpoints.getPipelines.initiate({}));
	return reads;
}

const pipelineJobEvent = (overrides: Partial<JobUpdatedEvent> = {}) =>
	unknownJobEvent({ type: 'ai.enrich', pipelineId: fakeUuid(), ...overrides });

async function mountProductList(store: AppStore, pageCount: number) {
	const pages = await cacheProductList(store, pageCount);
	const reads = servePages(API_ROUTES.PRODUCTS.LIST, pages, pageWithTotal);
	store.dispatch(productApi.endpoints.getProducts.initiate({}));
	return reads;
}

async function mountPipeline(store: AppStore, cached: Pipeline) {
	const reads: string[] = [];
	server.use(
		http.get(
			`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(cached.id)}`,
			({ request }) => {
				reads.push(request.url);
				return ok(cached);
			},
		),
	);
	await store.dispatch(
		pipelineApi.util.upsertQueryData('getPipeline', cached.id, cached),
	);
	store.dispatch(pipelineApi.endpoints.getPipeline.initiate(cached.id));
	return reads;
}

async function mountBilling(store: AppStore) {
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, ({ request }) => {
			reads.push(request.url);
			return ok(BILLING_STATES.freeNeverSubscribed);
		}),
	);
	store.dispatch(billingApi.endpoints.getBilling.initiate());
	await vi.waitFor(() => expect(reads).toHaveLength(1));
	return reads;
}

const billingInvalidations = (dispatch: DispatchSpy) =>
	invalidations(dispatch).filter((tags) => tags.includes('Billing'));

async function cacheJob(store: AppStore, cached: Job) {
	await store.dispatch(
		jobApi.util.upsertQueryData('getJob', cached.id, cached),
	);
}

// How long after now the provider calls connect() again, moving the fake timers until it does.
async function waitForConnectCall(socket: FakeSocket): Promise<number> {
	const from = Date.now();
	const calls = socket.connect.mock.calls.length;
	for (
		let step = 0;
		step < 5 && socket.connect.mock.calls.length === calls;
		step += 1
	) {
		await vi.advanceTimersToNextTimerAsync();
	}
	return Date.now() - from;
}

describe('RealtimeProvider · lifecycle', () => {
	it('WHEN signed in THEN one socket on /events, connect() once, connecting; the handshake sends the current token and nothing is emitted (RT-01, RT-16)', async () => {
		const { store } = await renderRealtime();

		expect(screen.getByText('Jobs')).toBeVisible();
		expect(fakeSockets()).toHaveLength(1);
		const socket = lastFakeSocket();
		expect(socket.nsp).toBe('/events');
		expect(socket.io.uri).toBe(apiUrl);
		expect(socket.connect).toHaveBeenCalledTimes(1);
		expect(statusOf(store)).toBe('connecting');

		socket.simulateConnect();
		socket.serverEmit('job.updated', unknownJobEvent());

		expect(socket.handshakes).toStrictEqual([{ token: TOKEN }]);
		expect(socket.emitted).toStrictEqual([]);
	});

	it.each([
		['unknown', () => makeStore()],
		[
			'signed-out',
			() =>
				makeStore({
					session: { ...initialSessionState, status: 'signed-out' },
				}),
		],
	])(
		'WHEN the session is %s THEN nothing connects: no socket, idle',
		async (_status, store) => {
			const rendered = await renderRealtime({ store: store() });

			expect(fakeSockets()).toHaveLength(0);
			expect(statusOf(rendered.store)).toBe('idle');
		},
	);

	it('WHEN the session ends while the runtime is still loading THEN no socket opens, and the next sign-in opens exactly one', async () => {
		const store = makeStore(signedInState());
		renderWithProviders(
			<RealtimeProvider>
				<p>Jobs</p>
			</RealtimeProvider>,
			{ store },
		);

		act(() => {
			store.dispatch(signedOut());
		});
		await runtimeLoaded();

		expect(fakeSockets()).toHaveLength(0);
		expect(statusOf(store)).toBe('idle');

		act(() => {
			store.dispatch(signedIn(viewer()));
		});
		await runtimeLoaded();

		expect(fakeSockets()).toHaveLength(1);
		expect(lastFakeSocket().connect).toHaveBeenCalledTimes(1);
		expect(statusOf(store)).toBe('connecting');
	});

	it('WHEN the session leaves signed-in THEN disconnect(), every listener it added removed from the socket, the Manager and the window, idle (RT-13, SESSION-16)', async () => {
		const addToWindow = vi.spyOn(window, 'addEventListener');
		const removeFromWindow = vi.spyOn(window, 'removeEventListener');
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		const windowListeners = addToWindow.mock.calls.map(
			([type, listener]) => [type, listener] as const,
		);
		expect(windowListeners.map(([type]) => type)).toStrictEqual([
			'online',
			'offline',
		]);

		act(() => {
			store.dispatch(signedOut());
		});

		expect(socket.disconnect).toHaveBeenCalledTimes(1);
		expect(socket.active).toBe(false);
		expect(socket.eventNames()).toStrictEqual([]);
		expect(socket.io.eventNames()).toStrictEqual([]);
		for (const [type, listener] of windowListeners) {
			expect(removeFromWindow).toHaveBeenCalledWith(type, listener);
		}
		expect(statusOf(store)).toBe('idle');
	});

	it('WHEN the session leaves signed-in THEN the events kept for answers still on their way are forgotten', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		const [kept, dropped] = [job(), job()];
		for (const answer of [kept, dropped]) {
			socket.serverEmit(
				'job.updated',
				jobUpdatedEvent(answer, { status: 'RUNNING', updatedAt: LATER }),
			);
		}
		expect(withEarlyJobEvent(kept).status).toBe('RUNNING');

		act(() => {
			store.dispatch(signedOut());
		});

		expect(withEarlyJobEvent(dropped)).toBe(dropped);
	});

	it('WHEN signed out, then signed in again in the same tab THEN a new socket each time (RT-17)', async () => {
		const store = makeStore({
			session: { ...initialSessionState, status: 'signed-out' },
		});
		await renderRealtime({ store });

		act(() => {
			store.dispatch(signedIn(viewer()));
		});
		await runtimeLoaded();
		const first = lastFakeSocket();
		act(() => {
			store.dispatch(signedOut());
		});
		act(() => {
			store.dispatch(signedIn(viewer()));
		});
		await runtimeLoaded();
		const second = lastFakeSocket();

		expect(fakeSockets()).toHaveLength(2);
		expect(second).not.toBe(first);
		expect(first.disconnect).toHaveBeenCalledTimes(1);
		expect(second.connect).toHaveBeenCalledTimes(1);
		expect(second.active).toBe(true);
		expect(statusOf(store)).toBe('connecting');
	});

	it('WHEN the provider unmounts THEN its socket is disconnected and the status is idle', async () => {
		const { store, unmount } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();

		unmount();

		expect(socket.disconnect).toHaveBeenCalledTimes(1);
		expect(statusOf(store)).toBe('idle');
	});

	it("WHEN Strict Mode runs the effect twice THEN the first run's import is dropped: one socket per tab", async () => {
		const { store } = await renderRealtime({ strict: true });

		expect(fakeSockets()).toHaveLength(1);
		const socket = lastFakeSocket();
		expect(socket.connect).toHaveBeenCalledTimes(1);
		expect(socket.active).toBe(true);

		socket.simulateConnect();
		expect(statusOf(store)).toBe('live');
	});
});

describe('RealtimeProvider · the session changes mid-connect', () => {
	it('WHEN the token is refreshed for the same user before the handshake THEN the socket stays and the handshake sends the new token', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();

		setAccessToken(REFRESHED_TOKEN);
		act(() => {
			store.dispatch(signedIn(viewer()));
		});
		socket.simulateConnect();

		expect(fakeSockets()).toHaveLength(1);
		expect(socket.disconnect).not.toHaveBeenCalled();
		expect(socket.handshakes).toStrictEqual([{ token: REFRESHED_TOKEN }]);
		expect(statusOf(store)).toBe('live');
	});

	it("WHEN a refresh answers another user mid-connect THEN that socket is disposed and a new one connects; the old one's late events change nothing", async () => {
		const { store, dispatch } = await renderRealtime();
		const old = lastFakeSocket();

		act(() => {
			store.dispatch(signedIn(OTHER_VIEWER));
		});
		const fresh = lastFakeSocket();

		expect(fresh).not.toBe(old);
		expect(old.disconnect).toHaveBeenCalledTimes(1);
		expect(fresh.connect).toHaveBeenCalledTimes(1);
		expect(statusOf(store)).toBe('connecting');

		dispatch.mockClear();
		old.fire('connect');
		old.fire('job.updated', unknownJobEvent());
		old.fire('disconnect', 'io server disconnect');
		old.fire('connect_error', new Error('unauthorized'));
		old.io.simulateReconnectFailed();

		expect(dispatch).not.toHaveBeenCalled();
		expect(statusOf(store)).toBe('connecting');
		vi.advanceTimersByTime(SOCKET_UNAVAILABLE_RETRY_MS);
		expect(old.connect).toHaveBeenCalledTimes(1);
	});
});

describe('RealtimeProvider · status (SHELL-02)', () => {
	it('WHEN the socket connects THEN live; a drop while active → reconnecting; the reconnect → live', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();

		socket.simulateConnect();
		expect(statusOf(store)).toBe('live');

		socket.simulateDisconnect('transport close');
		expect(socket.active).toBe(true);
		expect(statusOf(store)).toBe('reconnecting');

		socket.simulateConnect();
		expect(statusOf(store)).toBe('live');
	});

	it('WHEN the first connection keeps failing THEN connecting until OFFLINE_AFTER_MS, then offline; a connect → live', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();

		socket.simulateTransportError();
		socket.io.simulateReconnectAttempt(1);
		socket.io.simulateReconnectError();
		vi.advanceTimersByTime(OFFLINE_AFTER_MS - 1);
		expect(statusOf(store)).toBe('connecting');

		vi.advanceTimersByTime(1);
		expect(statusOf(store)).toBe('offline');

		socket.simulateConnect();
		expect(statusOf(store)).toBe('live');
	});

	it('WHEN the socket drops after being live THEN the 30 s are counted from the drop, not from its creation', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		vi.advanceTimersByTime(10_000);
		socket.simulateConnect();
		vi.advanceTimersByTime(10_000);

		socket.simulateDisconnect('ping timeout');
		vi.advanceTimersByTime(OFFLINE_AFTER_MS - 1);
		expect(statusOf(store)).toBe('reconnecting');

		vi.advanceTimersByTime(1);
		expect(statusOf(store)).toBe('offline');
	});

	it('WHEN the Manager emits reconnect_attempt THEN the status is re-derived (offline → reconnecting); the same event on the socket changes nothing', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		setBrowserOnline(false);
		socket.simulateDisconnect('transport close');
		expect(statusOf(store)).toBe('offline');

		setBrowserOnline(true);
		socket.fire('reconnect_attempt', 1);
		expect(statusOf(store)).toBe('offline');

		socket.io.simulateReconnectAttempt(1);
		expect(statusOf(store)).toBe('reconnecting');
	});

	it('WHEN the window goes offline THEN offline at once; online before the 30 s mark → connecting (never live) or reconnecting', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();

		setBrowserOnline(false);
		window.dispatchEvent(new Event('offline'));
		expect(statusOf(store)).toBe('offline');
		setBrowserOnline(true);
		window.dispatchEvent(new Event('online'));
		expect(statusOf(store)).toBe('connecting');

		socket.simulateConnect();
		socket.simulateDisconnect('transport close');
		setBrowserOnline(false);
		window.dispatchEvent(new Event('offline'));
		expect(statusOf(store)).toBe('offline');
		setBrowserOnline(true);
		window.dispatchEvent(new Event('online'));
		expect(statusOf(store)).toBe('reconnecting');
	});

	it('WHEN the browser is offline at sign-in THEN offline at once', async () => {
		setBrowserOnline(false);
		const { store } = await renderRealtime();

		expect(statusOf(store)).toBe('offline');
	});

	it('WHEN the Manager gives up (reconnect_failed) THEN offline', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		socket.simulateDisconnect('transport close');

		socket.io.simulateReconnectFailed();

		expect(statusOf(store)).toBe('offline');
	});

	it("WHEN the server drops the socket ('io server disconnect') THEN reconnecting, and connect() after SOCKET_UNAVAILABLE_RETRY_MS", async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();

		socket.simulateDisconnect('io server disconnect');
		expect(statusOf(store)).toBe('reconnecting');

		vi.advanceTimersByTime(SOCKET_UNAVAILABLE_RETRY_MS - 1);
		expect(socket.connect).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);
	});

	it('WHEN the server keeps dropping the socket right after it connects THEN each reconnect waits longer: 5, 10, 20, 40, 60, 60 s, one refetch per connect', async () => {
		const { dispatch } = await renderRealtime();
		const socket = lastFakeSocket();

		const waits = [];
		for (let drop = 0; drop < 6; drop += 1) {
			socket.simulateConnect();
			vi.advanceTimersByTime(1_000);
			socket.simulateDisconnect('io server disconnect');
			waits.push(await waitForConnectCall(socket));
		}

		expect(waits).toStrictEqual([
			5_000, 10_000, 20_000, 40_000, 60_000, 60_000,
		]);
		expect(invalidations(dispatch)).toHaveLength(6);
	});

	it('WHEN a connection after quick drops stays up for SOCKET_STABLE_AFTER_MS THEN the next server drop waits SOCKET_UNAVAILABLE_RETRY_MS again', async () => {
		await renderRealtime();
		const socket = lastFakeSocket();
		const waitAfterUp = async (upMs: number) => {
			socket.simulateConnect();
			vi.advanceTimersByTime(upMs);
			socket.simulateDisconnect('io server disconnect');
			return waitForConnectCall(socket);
		};

		expect(await waitAfterUp(1_000)).toBe(SOCKET_UNAVAILABLE_RETRY_MS);
		expect(await waitAfterUp(1_000)).toBe(2 * SOCKET_UNAVAILABLE_RETRY_MS);
		expect(await waitAfterUp(SOCKET_STABLE_AFTER_MS - 1)).toBe(
			4 * SOCKET_UNAVAILABLE_RETRY_MS,
		);
		expect(await waitAfterUp(SOCKET_STABLE_AFTER_MS)).toBe(
			SOCKET_UNAVAILABLE_RETRY_MS,
		);
	});

	it('WHEN signed out during the wait after a server drop THEN the timer does not connect the disposed socket', async () => {
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		socket.simulateDisconnect('io server disconnect');

		act(() => {
			store.dispatch(signedOut());
		});
		vi.advanceTimersByTime(SOCKET_UNAVAILABLE_RETRY_MS);

		expect(socket.connect).toHaveBeenCalledTimes(1);
		expect(statusOf(store)).toBe('idle');
	});
});

describe('RealtimeProvider · every connect refetches what is on screen (RT-04)', () => {
	it('WHEN the socket connects, the first time and after a drop THEN one invalidateTags of Job, Pipeline, Product and Billing each time, the pending tags in it', async () => {
		const { dispatch } = await renderRealtime();
		const socket = lastFakeSocket();

		socket.simulateConnect();
		expect(invalidations(dispatch)).toStrictEqual([CONNECT_TYPES]);

		socket.serverEmit('job.updated', unknownJobEvent());
		socket.simulateDisconnect('transport close');
		socket.simulateConnect();
		vi.advanceTimersByTime(10_000);

		expect(invalidations(dispatch)).toStrictEqual([
			CONNECT_TYPES,
			[{ type: 'Job', id: 'LIST' }, ...CONNECT_TYPES],
		]);
	});

	it('WHEN the refetch after a connect answers 429 THEN the loaded pages stay and nothing retries it on a timer (X-429-04)', async () => {
		const store = makeStore(signedInState());
		await mountJobList(store, 2);
		const reads: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				reads.push(request.url);
				return fail(429, 'TOO_MANY_REQUESTS', 'Too many requests');
			}),
		);
		await renderRealtime({ store });

		lastFakeSocket().simulateConnect();
		await vi.waitFor(() => expect(reads).toHaveLength(1));
		await vi.advanceTimersByTimeAsync(60_000);

		expect(reads).toHaveLength(1);
		expect(selectLoadedJobListPages(store.getState())).toBe(2);
	});

	it('WHEN the socket connects THEN the jobs this tab sent for products, still on their way, are looked up in their type’s list, and one that ended meanwhile is let go', async () => {
		const ended = job({ type: 'image.process', status: 'SUCCEEDED' });
		recordSentJob('image.process', { id: ended.id, status: 'QUEUED' }, [
			'SKU-1',
		]);
		const lookups: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				const type = new URL(request.url).searchParams.get('type');
				if (type !== null) lookups.push(type);
				return ok(page(type === 'image.process' ? [ended] : []));
			}),
		);
		await renderRealtime();

		lastFakeSocket().simulateConnect();

		await vi.waitFor(() => expect(getProductBatches().sent).toStrictEqual([]));
		expect(lookups).toStrictEqual(['image.process']);
	});

	it('WHEN the socket connects THEN a batch whose answer was lost is looked up among its type’s jobs, and joins the jobs on their way when Relay has it', async () => {
		const key = '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77';
		startSending('ai.enrich', { skus: ['SKU-1'], key });
		stopSending('ai.enrich', key, { keep: true });
		const committed = job({
			type: 'ai.enrich',
			status: 'QUEUED',
			idempotencyKey: key,
			createdAt: new Date().toISOString(),
		});
		const lookups: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				const type = new URL(request.url).searchParams.get('type');
				if (type !== null) lookups.push(type);
				return ok(page(type === 'ai.enrich' ? [committed] : []));
			}),
		);
		await renderRealtime();

		lastFakeSocket().simulateConnect();

		await vi.waitFor(() =>
			expect(getProductBatches().sent).toStrictEqual([
				expect.objectContaining({ id: committed.id, skus: ['SKU-1'] }),
			]),
		);
		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
		expect(lookups).toStrictEqual(['ai.enrich']);
	});
});

describe("RealtimeProvider · connect_error 'unauthorized' (RT-03)", () => {
	it('WHEN the handshake is refused and the refresh answers a session THEN connect() again, and the handshake sends the new token', async () => {
		const refreshes = answerRefresh(refreshedSession);
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();

		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();

		expect(refreshes).toHaveLength(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);
		socket.simulateConnect();
		expect(socket.handshakes).toStrictEqual([{ token: REFRESHED_TOKEN }]);
		expect(statusOf(store)).toBe('live');
	});

	it('WHEN the refresh answers signed-out THEN the token is cleared, the session ends as expired, the socket is disconnected and idle', async () => {
		answerRefresh(refreshSignedOut);
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();

		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();

		expect(getAccessToken()).toBeNull();
		expect(selectSession(store.getState())).toMatchObject({
			status: 'signed-out',
			endReason: 'expired',
		});
		expect(socket.connect).toHaveBeenCalledTimes(1);
		expect(socket.disconnect).toHaveBeenCalledTimes(1);
		expect(statusOf(store)).toBe('idle');
	});

	it('WHEN the refresh answers unavailable THEN connect() after SOCKET_UNAVAILABLE_RETRY_MS, not before, and the session stays', async () => {
		answerRefresh(refreshUnavailable);
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		socket.simulateDisconnect('transport close');

		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();
		expect(statusOf(store)).toBe('reconnecting');

		vi.advanceTimersByTime(SOCKET_UNAVAILABLE_RETRY_MS - 1);
		expect(socket.connect).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);
		expect(selectSession(store.getState()).status).toBe('signed-in');
	});

	it('WHEN another connect_error arrives (xhr poll error) THEN no refresh and no connect(): the Manager retries on its own', async () => {
		const refreshes = answerRefresh(refreshedSession);
		await renderRealtime();
		const socket = lastFakeSocket();

		socket.simulateTransportError('xhr poll error');
		await vi.advanceTimersByTimeAsync(SOCKET_UNAVAILABLE_RETRY_MS);

		expect(refreshes).toHaveLength(0);
		expect(socket.connect).toHaveBeenCalledTimes(1);
	});

	it('WHEN the user signs out while the refresh runs THEN its session answer neither reconnects the old socket nor opens a new one', async () => {
		const release = holdRefresh(refreshedSession);
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateHandshakeRefused('unauthorized');

		act(() => {
			store.dispatch(signedOut());
		});
		release();
		await waitForRefresh();

		expect(socket.connect).toHaveBeenCalledTimes(1);
		expect(fakeSockets()).toHaveLength(1);
		expect(statusOf(store)).toBe('idle');
	});

	it('WHEN a refresh answers signed-out after a sign-out and a new sign-in THEN the new session and its socket are left alone', async () => {
		const release = holdRefresh(refreshSignedOut);
		const { store } = await renderRealtime();
		const old = lastFakeSocket();
		old.simulateHandshakeRefused('unauthorized');

		act(() => {
			store.dispatch(signedOut());
		});
		setAccessToken(REFRESHED_TOKEN);
		act(() => {
			store.dispatch(signedIn(viewer()));
		});
		await runtimeLoaded();
		const fresh = lastFakeSocket();
		release();
		await waitForRefresh();

		expect(selectSession(store.getState()).status).toBe('signed-in');
		expect(getAccessToken()).toBe(REFRESHED_TOKEN);
		expect(fresh).not.toBe(old);
		expect(fresh.disconnect).not.toHaveBeenCalled();
		expect(old.connect).toHaveBeenCalledTimes(1);
	});

	it("WHEN the refresh answers another account THEN the old socket is not reconnected: the new account's socket connects instead", async () => {
		answerRefresh(refreshedSession);
		const { store } = await renderRealtime();
		const old = lastFakeSocket();
		// What the session runtime does when a new token names another user.
		const stop = subscribeAccessToken(() => {
			store.dispatch(signedIn(OTHER_VIEWER));
		});

		old.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();
		stop();

		const fresh = lastFakeSocket();
		expect(fresh).not.toBe(old);
		expect(old.connect).toHaveBeenCalledTimes(1);
		expect(old.disconnect).toHaveBeenCalledTimes(1);
		expect(fresh.connect).toHaveBeenCalledTimes(1);
		fresh.simulateConnect();
		expect(fresh.handshakes).toStrictEqual([{ token: REFRESHED_TOKEN }]);
	});

	it('WHEN signed out during the wait after an unavailable refresh THEN the disposed socket is not connected', async () => {
		answerRefresh(refreshUnavailable);
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();

		act(() => {
			store.dispatch(signedOut());
		});
		vi.advanceTimersByTime(SOCKET_UNAVAILABLE_RETRY_MS);

		expect(socket.connect).toHaveBeenCalledTimes(1);
	});
});

// Refuses each handshake the provider starts; returns when, after `start`, it called connect() again.
async function refuseHandshakes(
	socket: FakeSocket,
	count: number,
	start: number,
): Promise<number[]> {
	const connectedAt: number[] = [];
	for (let refused = 0; refused < count; refused += 1) {
		const calls = socket.connect.mock.calls.length;
		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();
		for (
			let step = 0;
			step < 5 && socket.connect.mock.calls.length === calls;
			step += 1
		) {
			await vi.advanceTimersToNextTimerAsync();
		}
		connectedAt.push(Date.now() - start);
	}
	return connectedAt;
}

const waitsBetween = (times: number[]) =>
	times.slice(1).map((at, index) => at - times[index]);

describe('RealtimeProvider · refused handshakes: one refresh per 15 s, then backoff', () => {
	it('WHEN the handshake is refused again and again after a good refresh THEN one refresh per 15 s at most, and connect() waits 5, 10, 20, 40, 60, 60 s', async () => {
		const refreshes = answerRefresh(refreshedSession);
		await renderRealtime();
		const socket = lastFakeSocket();
		const start = Date.now();

		const connects = await refuseHandshakes(socket, 11, start);

		expect(connects).toStrictEqual([
			0, 5_000, 15_000, 15_000, 35_000, 35_000, 75_000, 75_000, 135_000,
			135_000, 195_000,
		]);
		expect(waitsBetween(connects).filter((wait) => wait > 0)).toStrictEqual([
			5_000, 10_000, 20_000, 40_000, 60_000, 60_000,
		]);
		expect(refreshes.map((at) => at - start)).toStrictEqual([
			0, 15_000, 35_000, 75_000, 135_000,
		]);
		expect(
			refreshes.filter((at) => at - start < REFRESH_RETRY_MS),
		).toHaveLength(1);
	});

	it('WHEN a refusal comes just under 15 s after the refresh THEN no refresh; the next one, past 15 s, refreshes once more', async () => {
		const refreshes = answerRefresh(refreshedSession);
		await renderRealtime();
		const socket = lastFakeSocket();
		const start = Date.now();
		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();
		expect(socket.connect).toHaveBeenCalledTimes(2);

		vi.advanceTimersByTime(REFRESH_RETRY_MS - 1);
		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();
		expect(refreshes).toHaveLength(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);

		vi.advanceTimersByTime(SOCKET_UNAVAILABLE_RETRY_MS);
		expect(socket.connect).toHaveBeenCalledTimes(3);
		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();

		expect(refreshes.map((at) => at - start)).toStrictEqual([
			0,
			REFRESH_RETRY_MS - 1 + SOCKET_UNAVAILABLE_RETRY_MS,
		]);
		expect(socket.connect).toHaveBeenCalledTimes(4);
	});

	it('WHEN a connection stays up for SOCKET_STABLE_AFTER_MS THEN the refresh limit and the backoff start over when it drops', async () => {
		const refreshes = answerRefresh(refreshedSession);
		await renderRealtime();
		const socket = lastFakeSocket();
		const start = Date.now();
		expect(await refuseHandshakes(socket, 2, start)).toStrictEqual([0, 5_000]);
		expect(refreshes).toHaveLength(1);

		socket.simulateConnect();
		vi.advanceTimersByTime(SOCKET_STABLE_AFTER_MS);
		socket.simulateDisconnect('transport close');
		const connects = await refuseHandshakes(socket, 2, start);

		expect(refreshes.map((at) => at - start)).toStrictEqual([0, 15_000]);
		expect(connects).toStrictEqual([15_000, 20_000]);
	});

	it('WHEN a connection drops sooner than SOCKET_STABLE_AFTER_MS THEN neither starts over: no refresh within 15 s, and the backoff keeps growing', async () => {
		const refreshes = answerRefresh(refreshedSession);
		await renderRealtime();
		const socket = lastFakeSocket();
		const start = Date.now();
		expect(await refuseHandshakes(socket, 2, start)).toStrictEqual([0, 5_000]);

		socket.simulateConnect();
		vi.advanceTimersByTime(SOCKET_STABLE_AFTER_MS - 1);
		socket.simulateDisconnect('transport close');
		const connects = await refuseHandshakes(socket, 2, start);

		expect(connects).toStrictEqual([24_999, 24_999]);
		expect(refreshes.map((at) => at - start)).toStrictEqual([0, 24_999]);
	});

	it('WHEN the refused handshake carried a token that a refresh has since replaced THEN connect() again with no refresh; the token counts as sent when the Manager opens', async () => {
		const refreshes = answerRefresh(refreshedSession);
		await renderRealtime();
		const socket = lastFakeSocket();
		socket.io.fire('open');
		setAccessToken(REFRESHED_TOKEN);

		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();

		expect(refreshes).toHaveLength(0);
		expect(socket.connect).toHaveBeenCalledTimes(2);
		socket.simulateConnect();
		expect(socket.handshakes).toStrictEqual([{ token: REFRESHED_TOKEN }]);

		setAccessToken(THIRD_TOKEN);
		socket.simulateDisconnect('transport close');
		socket.io.fire('open');
		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();

		expect(refreshes).toHaveLength(1);
		expect(socket.connect).toHaveBeenCalledTimes(3);
	});

	it('WHEN every refresh answers unavailable THEN connect() waits 5, 10, 20, 40, 60, 60 s and the refreshes stay one per 15 s at most', async () => {
		const refreshes = answerRefresh(refreshUnavailable);
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		const start = Date.now();

		const connects = await refuseHandshakes(socket, 6, start);

		expect(waitsBetween([0, ...connects])).toStrictEqual([
			5_000, 10_000, 20_000, 40_000, 60_000, 60_000,
		]);
		expect(refreshes.map((at) => at - start)).toStrictEqual([
			0, 15_000, 35_000, 75_000, 135_000,
		]);
		expect(selectSession(store.getState()).status).toBe('signed-in');
	});

	it('WHEN signed out during a backoff wait THEN neither connect() nor a refresh fires', async () => {
		const refreshes = answerRefresh(refreshedSession);
		const { store } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();
		socket.simulateHandshakeRefused('unauthorized');
		await waitForRefresh();

		vi.advanceTimersByTime(1_000);
		act(() => {
			store.dispatch(signedOut());
		});
		await vi.advanceTimersByTimeAsync(SOCKET_RETRY_MAX_MS * 2);

		expect(refreshes).toHaveLength(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);
		expect(statusOf(store)).toBe('idle');
	});
});

describe('RealtimeProvider · job.updated → reactions → one batcher', () => {
	it('WHEN an event finishes a cached job THEN getJob is patched at once and its tags go out together after the window, never as a GET', async () => {
		const store = makeStore(signedInState());
		const running = job({ type: 'import.csv', status: 'RUNNING' });
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await cacheJob(store, running);
		dispatch.mockClear();

		socket.serverEmit(
			'job.updated',
			jobUpdatedEvent(running, { status: 'SUCCEEDED', updatedAt: LATER }),
		);

		expect(
			jobApi.endpoints.getJob.select(running.id)(store.getState()).data?.status,
		).toBe('SUCCEEDED');
		expect(invalidations(dispatch)).toStrictEqual([]);

		vi.advanceTimersByTime(INVALIDATION_BATCH_MS);
		expect(invalidations(dispatch)).toStrictEqual([
			[
				{ type: 'Job', id: 'LIST' },
				{ type: 'Job', id: running.id },
				{ type: 'Product', id: 'LIST' },
				'Billing',
			],
		]);
	});

	it('WHEN another tab re-drives dead letters this tab holds no copy of THEN the counts, as the sidebar badge holds them, are read again and drop', async () => {
		const store = makeStore(signedInState());
		const left = { ATTEMPTS_EXHAUSTED: 30 };
		const reads: string[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`,
				({ request }) => {
					reads.push(request.url);
					return ok(deadLetterCounts({ ...left }));
				},
			),
		);
		await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await store.dispatch(
			jobApi.util.upsertQueryData(
				'getDeadLetterCounts',
				{},
				deadLetterCounts({ ...left }),
			),
		);
		store.dispatch(jobApi.endpoints.getDeadLetterCounts.initiate({}));
		left.ATTEMPTS_EXHAUSTED = 0;

		for (let index = 0; index < 30; index += 1) {
			socket.serverEmit(
				'job.updated',
				unknownJobEvent({ status: 'QUEUED', attempts: 0 }),
			);
		}
		await vi.advanceTimersByTimeAsync(INVALIDATION_BATCH_MS);

		expect(reads).toHaveLength(1);
		expect(
			jobApi.endpoints.getDeadLetterCounts.select({})(store.getState()).data
				?.total,
		).toBe(0);
	});

	it('WHEN a RUNNING pipeline is cached and events keep coming THEN { Pipeline, id } at most once a second (RT-11, PIPE-08, OVER-06)', async () => {
		const store = makeStore(signedInState());
		const running = pipeline({ status: 'RUNNING' });
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		const reads = await mountPipeline(store, running);
		dispatch.mockClear();

		for (let index = 0; index < 20; index += 1) {
			socket.serverEmit('job.updated', unknownJobEvent());
			await vi.advanceTimersByTimeAsync(100);
		}

		expect(invalidationsOf(dispatch, 'Pipeline', running.id)).toHaveLength(2);
		expect(reads).toHaveLength(2);
	});

	it.each([
		['MOCK', 0],
		['CHARGE', 0],
		['import.csv', 1],
		['ai.enrich', 1],
		['image.process', 1],
	] as const)(
		'WHEN a cached %s job succeeds THEN %i { Product, LIST } invalidation (RT-12, PROD-11)',
		async (type, expected) => {
			const store = makeStore(signedInState());
			const running = job({ type, status: 'RUNNING' });
			const { dispatch } = await renderRealtime({ store });
			const socket = lastFakeSocket();
			socket.simulateConnect();
			await cacheJob(store, running);
			dispatch.mockClear();

			socket.serverEmit(
				'job.updated',
				jobUpdatedEvent(running, { status: 'SUCCEEDED', updatedAt: LATER }),
			);
			vi.advanceTimersByTime(INVALIDATION_BATCH_MS);

			expect(invalidationsOf(dispatch, 'Product', 'LIST')).toHaveLength(
				expected,
			);
		},
	);

	it('WHEN the cache never held the job THEN a SUCCEEDED event still refetches the products (a pipeline batch)', async () => {
		const { dispatch } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		dispatch.mockClear();

		socket.serverEmit('job.updated', unknownJobEvent({ status: 'SUCCEEDED' }));
		vi.advanceTimersByTime(INVALIDATION_BATCH_MS);

		expect(invalidationsOf(dispatch, 'Product', 'LIST')).toHaveLength(1);
	});

	it('WHEN the cache never held the job THEN a SUCCEEDED event also refreshes billing (a pipeline’s AI batch)', async () => {
		const { dispatch } = await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		dispatch.mockClear();

		socket.serverEmit('job.updated', unknownJobEvent({ status: 'SUCCEEDED' }));
		vi.advanceTimersByTime(INVALIDATION_BATCH_MS);

		expect(billingInvalidations(dispatch)).toHaveLength(1);
	});

	it('WHEN a pipelines list is on screen and an event names a pipeline THEN { Pipeline, LIST } goes out after the window and its page is read again, with no GET per pipeline', async () => {
		const store = makeStore(signedInState());
		const reads = await mountPipelineList(store, 1);
		const perPipeline: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}/:id`, ({ request }) => {
				perPipeline.push(request.url);
				return ok(pipeline());
			}),
		);
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await vi.waitFor(() => expect(reads).toHaveLength(1));
		reads.length = 0;
		dispatch.mockClear();

		socket.serverEmit('job.updated', pipelineJobEvent());
		vi.advanceTimersByTime(INVALIDATION_BATCH_MS - 1);
		expect(invalidationsOf(dispatch, 'Pipeline', 'LIST')).toHaveLength(0);

		vi.advanceTimersByTime(1);
		expect(invalidationsOf(dispatch, 'Pipeline', 'LIST')).toHaveLength(1);
		await vi.waitFor(() => expect(reads).toHaveLength(1));
		expect(perPipeline).toStrictEqual([]);
	});

	it.each([
		['null, a job outside any pipeline', null],
		['left out', undefined],
	])(
		'WHEN the event’s pipelineId is %s THEN { Pipeline, LIST } is not invalidated and the list is not read',
		async (_case, pipelineId) => {
			const store = makeStore(signedInState());
			const reads = await mountPipelineList(store, 1);
			const { dispatch } = await renderRealtime({ store });
			const socket = lastFakeSocket();
			socket.simulateConnect();
			await vi.waitFor(() => expect(reads).toHaveLength(1));
			reads.length = 0;
			dispatch.mockClear();

			socket.serverEmit(
				'job.updated',
				unknownJobEvent({ type: 'import.csv', pipelineId }),
			);
			await vi.advanceTimersByTimeAsync(10_000);

			expect(invalidationsOf(dispatch, 'Pipeline', 'LIST')).toHaveLength(0);
			expect(reads).toStrictEqual([]);
		},
	);

	it('WHEN a job this tab sent for products ends THEN its products are no longer on their way', async () => {
		const out = job({ type: 'image.process', status: 'RUNNING' });
		await renderRealtime();
		const socket = lastFakeSocket();
		socket.simulateConnect();
		recordSentJob('image.process', { id: out.id, status: 'QUEUED' }, ['SKU-1']);

		socket.serverEmit(
			'job.updated',
			jobUpdatedEvent(out, { status: 'RUNNING' }),
		);
		expect(getProductBatches().sent).toHaveLength(1);
		socket.serverEmit(
			'job.updated',
			jobUpdatedEvent(out, { status: 'SUCCEEDED', updatedAt: LATER }),
		);

		expect(getProductBatches().sent).toStrictEqual([]);
	});

	it('WHEN a cached image batch succeeds THEN the products refresh and billing does not', async () => {
		const store = makeStore(signedInState());
		const running = job({ type: 'image.process', status: 'RUNNING' });
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await cacheJob(store, running);
		dispatch.mockClear();

		socket.serverEmit(
			'job.updated',
			jobUpdatedEvent(running, { status: 'SUCCEEDED', updatedAt: LATER }),
		);
		vi.advanceTimersByTime(INVALIDATION_BATCH_MS);

		expect(invalidationsOf(dispatch, 'Product', 'LIST')).toHaveLength(1);
		expect(billingInvalidations(dispatch)).toHaveLength(0);
	});
});

describe('RealtimeProvider · a job page as its job runs (JOB-15)', () => {
	const fact = (label: string): HTMLElement | null =>
		screen.queryByText(label, { selector: 'dt *' })?.closest('div') ?? null;

	it.each<[string, JobStatus]>([
		['Done', 'SUCCEEDED'],
		['Failed', 'DEAD_LETTERED'],
	])(
		'WHEN the socket says the job started, reported progress and ended %s THEN Latest start shows a window after the start, Finished and Took a window after the end, each from one read, and the reports read nothing',
		async (badge, finalStatus) => {
			// RTK tells the page about a patch on an animation frame, so the fake clock follows real time.
			vi.useRealTimers();
			vi.useFakeTimers({
				shouldAdvanceTime: true,
				toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'],
			});
			const store = makeStore(signedInState());
			const queued = job({ status: 'QUEUED' });
			const running = {
				...queued,
				status: 'RUNNING',
				attempts: 1,
				progress: { processed: 1, total: 3 },
				startedAt: FIXTURE_TIMES.started,
				updatedAt: FIXTURE_TIMES.progressed,
			} as Job;
			const ended = {
				...running,
				status: finalStatus,
				progress: { processed: 3, total: 3 },
				result: finalStatus === 'SUCCEEDED' ? { sleptMs: 30 } : null,
				error:
					finalStatus === 'DEAD_LETTERED'
						? jobError('ATTEMPTS_EXHAUSTED', { attempt: 1 })
						: null,
				finishedAt: FIXTURE_TIMES.finished,
				updatedAt: FIXTURE_TIMES.finished,
			} as Job;
			let answer: Job = queued;
			const reads: string[] = [];
			server.use(
				http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(queued.id)}`, () => {
					reads.push(queued.id);
					return ok(answer);
				}),
			);
			const { rerender } = renderWithProviders(
				<RealtimeProvider>{null}</RealtimeProvider>,
				{ store },
			);
			await runtimeLoaded();
			const socket = lastFakeSocket();
			socket.simulateConnect();
			rerender(
				<RealtimeProvider>
					<JobDetailsPage id={queued.id} />
				</RealtimeProvider>,
			);
			expect(await screen.findByText('Waiting')).toBeInTheDocument();
			expect(reads).toHaveLength(1);

			const emit = async (event: JobUpdatedEvent) => {
				socket.serverEmit('job.updated', event);
				await act(settle);
			};
			const windowEnds = () =>
				act(() => vi.advanceTimersByTimeAsync(INVALIDATION_BATCH_MS));

			answer = running;
			await emit(jobUpdatedEvent(running));
			expect(screen.getByText('Running')).toBeInTheDocument();
			expect(fact('Latest start')).toBeNull();
			expect(reads).toHaveLength(1);
			await windowEnds();
			await waitFor(() =>
				expect(fact('Latest start')).toHaveTextContent(
					formatDateTime(FIXTURE_TIMES.started),
				),
			);
			expect(reads).toHaveLength(2);

			await emit(
				jobUpdatedEvent(running, {
					progress: { processed: 2, total: 3 },
					updatedAt: '2026-12-01T09:00:03.000Z',
				}),
			);
			await emit(
				jobUpdatedEvent(running, {
					progress: { processed: 3, total: 3 },
					updatedAt: '2026-12-01T09:00:04.000Z',
				}),
			);
			await windowEnds();
			await act(settle);
			expect(screen.getByText('3 of 3')).toBeInTheDocument();
			expect(reads).toHaveLength(2);

			answer = ended;
			await emit(jobUpdatedEvent(ended));
			expect(screen.getByText(badge)).toBeInTheDocument();
			expect(fact('Finished')).toBeNull();
			expect(fact('Took')).toBeNull();
			expect(reads).toHaveLength(2);
			await windowEnds();
			await waitFor(() => expect(fact('Took')).toHaveTextContent('3.5 s'));
			expect(fact('Finished')).toHaveTextContent(
				formatDateTime(FIXTURE_TIMES.finished),
			);
			expect(fact('Latest start')).toHaveTextContent(
				formatDateTime(FIXTURE_TIMES.started),
			);
			expect(reads).toHaveLength(3);
		},
	);
});

describe('RealtimeProvider · list windows (L26, RT-15)', () => {
	it.each([
		[0, INVALIDATION_BATCH_MS],
		[1, INVALIDATION_BATCH_MS],
		[3, 3_000],
	])(
		'WHEN %i job pages are loaded THEN { Job, LIST } goes out %i ms after the first event',
		async (pageCount, windowMs) => {
			const store = makeStore(signedInState());
			const { dispatch } = await renderRealtime({ store });
			const socket = lastFakeSocket();
			socket.simulateConnect();
			if (pageCount > 0) {
				await cacheJobList(
					store,
					pagesOf(pageCount, () => job()),
				);
			}
			expect(selectLoadedJobListPages(store.getState())).toBe(pageCount);
			dispatch.mockClear();

			socket.serverEmit('job.updated', unknownJobEvent());
			vi.advanceTimersByTime(windowMs - 1);
			expect(invalidationsOf(dispatch, 'Job', 'LIST')).toHaveLength(0);

			vi.advanceTimersByTime(1);
			expect(invalidationsOf(dispatch, 'Job', 'LIST')).toHaveLength(1);
		},
	);

	it('WHEN 5 product pages are loaded THEN { Product, LIST } goes out 5 s after the first SUCCEEDED event', async () => {
		const store = makeStore(signedInState());
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await mountProductList(store, 5);
		await vi.waitFor(() =>
			expect(selectLoadedProductPages(store.getState())).toBe(5),
		);
		dispatch.mockClear();

		socket.serverEmit('job.updated', unknownJobEvent({ status: 'SUCCEEDED' }));
		vi.advanceTimersByTime(4_999);
		expect(invalidationsOf(dispatch, 'Product', 'LIST')).toHaveLength(0);

		vi.advanceTimersByTime(1);
		expect(invalidationsOf(dispatch, 'Product', 'LIST')).toHaveLength(1);
	});

	it('WHEN 3 pipeline pages are loaded THEN { Pipeline, LIST } goes out 3 s after the first event that names a pipeline', async () => {
		const store = makeStore(signedInState());
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await store.dispatch(
			pipelineApi.util.upsertQueryData(
				'getPipelines',
				{},
				loadedPages(pagesOf(3, () => pipeline())),
			),
		);
		expect(selectLoadedPipelineListPages(store.getState())).toBe(3);
		dispatch.mockClear();

		socket.serverEmit('job.updated', pipelineJobEvent());
		vi.advanceTimersByTime(2_999);
		expect(invalidationsOf(dispatch, 'Pipeline', 'LIST')).toHaveLength(0);

		vi.advanceTimersByTime(1);
		expect(invalidationsOf(dispatch, 'Pipeline', 'LIST')).toHaveLength(1);
	});

	it('WHEN 200 events of a running pipeline arrive over 10 s with 2 loaded pipeline pages THEN at most 5 { Pipeline, LIST } invalidations and at most 10 GET /pipelines', async () => {
		const store = makeStore(signedInState());
		const reads = await mountPipelineList(store, 2);
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await vi.waitFor(() => expect(reads).toHaveLength(2));
		expect(selectLoadedPipelineListPages(store.getState())).toBe(2);
		reads.length = 0;
		dispatch.mockClear();

		const pipelineId = fakeUuid();
		for (let index = 0; index < 200; index += 1) {
			socket.serverEmit('job.updated', pipelineJobEvent({ pipelineId }));
			await vi.advanceTimersByTimeAsync(50);
		}
		await vi.advanceTimersByTimeAsync(10_000);

		const pipelineLists = invalidationsOf(dispatch, 'Pipeline', 'LIST');
		expect(pipelineLists.length).toBeGreaterThan(0);
		expect(pipelineLists.length).toBeLessThanOrEqual(5);
		expect(reads.length).toBeLessThanOrEqual(10);
		expect(selectLoadedPipelineListPages(store.getState())).toBe(2);
	});

	it('WHEN 500 events arrive over 5 s with 3 loaded job pages THEN at most 2 { Job, LIST } invalidations, at most 6 GET /jobs and no GET per job', async () => {
		const store = makeStore(signedInState());
		const reads = await mountJobList(store, 3);
		const perJob: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}/:id`, ({ request }) => {
				perJob.push(request.url);
				return ok(job());
			}),
		);
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await vi.waitFor(() => expect(reads).toHaveLength(3));
		expect(selectLoadedJobListPages(store.getState())).toBe(3);
		reads.length = 0;
		dispatch.mockClear();

		for (let index = 0; index < 500; index += 1) {
			socket.serverEmit('job.updated', unknownJobEvent());
			await vi.advanceTimersByTimeAsync(10);
		}
		await vi.advanceTimersByTimeAsync(10_000);

		const jobLists = invalidationsOf(dispatch, 'Job', 'LIST');
		expect(jobLists.length).toBeGreaterThan(0);
		expect(jobLists.length).toBeLessThanOrEqual(2);
		expect(reads.length).toBeLessThanOrEqual(6);
		expect(perJob).toStrictEqual([]);
		expect(selectLoadedJobListPages(store.getState())).toBe(3);
	});

	it('WHEN 100 SUCCEEDED events arrive over 10 s with 5 loaded product pages THEN at most 3 { Product, LIST } invalidations', async () => {
		const store = makeStore(signedInState());
		const reads = await mountProductList(store, 5);
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await vi.waitFor(() => expect(reads).toHaveLength(5));
		await vi.waitFor(() =>
			expect(selectLoadedProductPages(store.getState())).toBe(5),
		);
		reads.length = 0;
		dispatch.mockClear();

		for (let index = 0; index < 100; index += 1) {
			socket.serverEmit(
				'job.updated',
				unknownJobEvent({ status: 'SUCCEEDED' }),
			);
			await vi.advanceTimersByTimeAsync(100);
		}
		await vi.advanceTimersByTimeAsync(10_000);

		const productLists = invalidationsOf(dispatch, 'Product', 'LIST');
		expect(productLists.length).toBeGreaterThan(0);
		expect(productLists.length).toBeLessThanOrEqual(3);
		expect(reads.length).toBeLessThanOrEqual(15);
	});

	it('WHEN 100 SUCCEEDED events arrive over 10 s with billing on screen THEN billing is invalidated and read at most once a second', async () => {
		const store = makeStore(signedInState());
		const reads = await mountBilling(store);
		const { dispatch } = await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		await vi.waitFor(() => expect(reads).toHaveLength(2));
		reads.length = 0;
		dispatch.mockClear();

		for (let index = 0; index < 100; index += 1) {
			socket.serverEmit(
				'job.updated',
				unknownJobEvent({ status: 'SUCCEEDED' }),
			);
			await vi.advanceTimersByTimeAsync(100);
		}
		await vi.advanceTimersByTimeAsync(10_000);

		const billing = billingInvalidations(dispatch);
		expect(billing.length).toBeGreaterThan(0);
		expect(billing.length).toBeLessThanOrEqual(10);
		expect(reads.length).toBeLessThanOrEqual(10);
	});
});

function holdPost(route: string, answer: unknown) {
	const posts: string[] = [];
	let release = () => {};
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	server.use(
		http.post(`${apiUrl}${route}`, async ({ request }) => {
			posts.push(request.url);
			await held;
			return ok(answer, { status: 202 });
		}),
	);
	return { posts, release };
}

function startPipeline(store: AppStore) {
	return store.dispatch(
		pipelineApi.endpoints.startPipeline.initiate({
			key: uploadSlip().key,
			idempotencyKey: fakeUuid(),
		}),
	);
}

function failedImportPipeline() {
	const { replayed: _replayed, ...answered } = startedPipeline();
	const failed: Pipeline = {
		...answered,
		status: 'FAILED',
		jobs: {
			'import.csv': { DEAD_LETTERED: 1 },
			'pipeline.finalize': { SUCCEEDED: 1 },
		},
		summary: pipelineSummary('FAILED'),
		finishedAt: FIXTURE_TIMES.finished,
	};
	const importEvent = jobUpdatedEvent(
		job({
			type: 'import.csv',
			status: 'RUNNING',
			pipelineId: answered.id,
			id: answered.importJobId,
		}),
	);
	const finalizeEvent = jobUpdatedEvent(
		job({
			type: 'pipeline.finalize',
			status: 'SUCCEEDED',
			pipelineId: answered.id,
		}),
	);
	return { answered, failed, importEvent, finalizeEvent };
}

const cachedPipelineStatus = (store: AppStore, id: string) =>
	pipelineApi.endpoints.getPipeline.select(id)(store.getState()).data?.status;

describe('RealtimeProvider · answers and reads that the socket overtook', () => {
	it('WHEN a pipeline read fails while events keep coming THEN it is not read again', async () => {
		const store = makeStore(signedInState());
		await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		const missing = pipeline({ status: 'RUNNING' });
		const reads: string[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(missing.id)}`,
				async ({ request }) => {
					reads.push(request.url);
					await new Promise((resolve) => setTimeout(resolve, 80));
					return fail(404, 'PIPELINE_NOT_FOUND', 'Pipeline not found');
				},
			),
		);
		store.dispatch(pipelineApi.endpoints.getPipeline.initiate(missing.id));

		for (let index = 0; index < 30; index += 1) {
			socket.serverEmit('job.updated', unknownJobEvent());
			await vi.advanceTimersByTimeAsync(100);
		}

		expect(reads).toHaveLength(1);
	});

	it('WHEN events overtake the start’s answer and then its re-read, while the page mounts THEN one more read brings the failed pipeline', async () => {
		const store = makeStore(signedInState());
		await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		const { answered, failed, importEvent, finalizeEvent } =
			failedImportPipeline();
		const start = holdPost(API_ROUTES.PIPELINES.CREATE, {
			...answered,
			replayed: false,
		});
		let releaseRead = () => {};
		const readHeld = new Promise<void>((resolve) => {
			releaseRead = resolve;
		});
		const reads: Pipeline[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(answered.id)}`,
				async () => {
					if (reads.length > 0) {
						reads.push(failed);
						return ok(failed);
					}
					reads.push(answered);
					await readHeld;
					return ok(answered);
				},
			),
		);

		const started = startPipeline(store);
		await vi.waitFor(() => expect(start.posts).toHaveLength(1));
		socket.serverEmit('job.updated', importEvent);
		start.release();
		await started;
		await vi.waitFor(() => expect(reads).toHaveLength(1));
		store.dispatch(pipelineApi.endpoints.getPipeline.initiate(answered.id));
		socket.serverEmit('job.updated', finalizeEvent);
		await vi.advanceTimersByTimeAsync(INVALIDATION_BATCH_MS);
		releaseRead();

		await vi.waitFor(() =>
			expect(cachedPipelineStatus(store, answered.id)).toBe('FAILED'),
		);
		expect(reads).toStrictEqual([answered, failed]);
	});

	it('WHEN the socket reconnects while a start is on its way THEN its answer shows and one read brings the pipeline as it now is', async () => {
		const store = makeStore(signedInState());
		await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		const { answered, failed } = failedImportPipeline();
		const start = holdPost(API_ROUTES.PIPELINES.CREATE, {
			...answered,
			replayed: false,
		});
		const reads: string[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(answered.id)}`,
				({ request }) => {
					reads.push(request.url);
					return ok(failed);
				},
			),
		);

		const started = startPipeline(store);
		await vi.waitFor(() => expect(start.posts).toHaveLength(1));
		socket.simulateDisconnect('transport close');
		socket.simulateConnect();
		start.release();
		await started;

		await vi.waitFor(() =>
			expect(cachedPipelineStatus(store, answered.id)).toBe('FAILED'),
		);
		expect(reads).toHaveLength(1);
	});

	it('WHEN the socket reconnects while a submit is on its way THEN one read brings the job its answer predates', async () => {
		const store = makeStore(signedInState());
		await renderRealtime({ store });
		const socket = lastFakeSocket();
		socket.simulateConnect();
		const queued = job({ type: 'MOCK', status: 'QUEUED' });
		const succeeded: Job = {
			...queued,
			status: 'SUCCEEDED',
			attempts: 1,
			updatedAt: LATER,
			finishedAt: LATER,
		};
		const submit = holdPost(API_ROUTES.JOBS.CREATE, {
			...queued,
			replayed: false,
		});
		const reads: string[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.BY_ID(queued.id)}`,
				({ request }) => {
					reads.push(request.url);
					return ok(succeeded);
				},
			),
		);

		const submitted = store.dispatch(
			jobApi.endpoints.submitJob.initiate({
				idempotencyKey: fakeUuid(),
				type: 'MOCK',
				payload: {},
			}),
		);
		await vi.waitFor(() => expect(submit.posts).toHaveLength(1));
		socket.simulateDisconnect('transport close');
		socket.simulateConnect();
		submit.release();
		await submitted;

		await vi.waitFor(() => expect(reads).toHaveLength(1));
		await vi.waitFor(() =>
			expect(
				jobApi.endpoints.getJob.select(queued.id)(store.getState()).data,
			).toStrictEqual(succeeded),
		);
	});
});
