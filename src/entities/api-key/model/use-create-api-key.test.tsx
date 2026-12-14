import { act, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import {
	API_ROUTES,
	HTTP_STATUS_CODES,
	NETWORK_ERROR_MESSAGE,
} from '@/shared/config';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { settle } from '@/__tests__/async';
import { apiKey, createdApiKey } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { ApiKey } from './api-key';
import type { CreatedApiKey } from './create-api-key';
import { useCreateApiKey } from './use-create-api-key';
import { useGetApiKeys } from './use-get-api-keys';

const LIST_URL = `${apiUrl}${API_ROUTES.API_KEYS.LIST}`;
const CREATE_URL = `${apiUrl}${API_ROUTES.API_KEYS.CREATE}`;

const CREATED_AS_LISTED = apiKey({ name: 'Shop sync', scopes: ['read'] });
const CREATED = createdApiKey(CREATED_AS_LISTED);
const SECRET = CREATED.key;
const REVOKED = apiKey({ revokedAt: '2026-11-30T08:00:00.000Z' });

const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;
const TOAST_METHODS = [
	'success',
	'error',
	'info',
	'warning',
	'message',
] as const;

function answerList(answers: ApiKey[][]): { calls: () => number } {
	let calls = 0;
	server.use(
		http.get(LIST_URL, () => {
			const answer = answers[Math.min(calls, answers.length - 1)];
			calls += 1;
			return ok(answer);
		}),
	);
	return { calls: () => calls };
}

function renderListAndCreate(options?: Parameters<typeof useCreateApiKey>[0]) {
	return renderHookWithProviders(() => ({
		list: useGetApiKeys(),
		create: useCreateApiKey(options),
	}));
}

function spyOnOutputs() {
	return [
		...CONSOLE_METHODS.map((method) => vi.spyOn(console, method)),
		...TOAST_METHODS.map((method) => vi.spyOn(toast, method)),
	];
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('useCreateApiKey', () => {
	it('WHEN a key is created THEN POST /api-keys gets the name and scopes and the result holds the secret', async () => {
		answerList([[REVOKED], [CREATED_AS_LISTED, REVOKED]]);
		let body: unknown = null;
		server.use(
			http.post(CREATE_URL, async ({ request }) => {
				body = await request.json();
				return ok(CREATED, { status: HTTP_STATUS_CODES.CREATED });
			}),
		);

		const { result } = renderListAndCreate();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<CreatedApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
		});

		expect(body).toStrictEqual({ name: 'Shop sync', scopes: ['read'] });
		expect(outcome).toStrictEqual({ ok: true, data: CREATED });
	});

	it('WHEN a key is created THEN the list refetches and shows it, without the secret', async () => {
		const list = answerList([[REVOKED], [CREATED_AS_LISTED, REVOKED]]);
		server.use(
			http.post(CREATE_URL, () =>
				ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }),
			),
		);

		const { result } = renderListAndCreate();
		await waitFor(() =>
			expect(result.current.list.apiKeys).toStrictEqual([REVOKED]),
		);

		await act(async () => {
			await result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
		});

		await waitFor(() =>
			expect(result.current.list.apiKeys).toStrictEqual([
				CREATED_AS_LISTED,
				REVOKED,
			]),
		);
		expect(list.calls()).toBe(2);
		expect(result.current.list.apiKeys?.[0]).not.toHaveProperty('key');
	});

	it('WHEN a key is created and the list has refetched THEN no query cache entry holds a `key` field and the secret is nowhere in the store', async () => {
		answerList([[REVOKED], [CREATED_AS_LISTED, REVOKED]]);
		server.use(
			http.post(CREATE_URL, () =>
				ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }),
			),
		);

		const { result, store } = renderListAndCreate();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		const statesSeen: string[] = [];
		const unsubscribe = store.subscribe(() => {
			statesSeen.push(JSON.stringify(store.getState()));
		});
		await act(async () => {
			await result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
		});
		await waitFor(() => expect(result.current.list.apiKeys).toHaveLength(2));
		unsubscribe();

		const { queries, mutations } = store.getState().api;
		for (const entry of Object.values(queries)) {
			const rows: unknown[] = Array.isArray(entry?.data)
				? entry.data
				: [entry?.data];
			for (const row of rows) expect(row).not.toHaveProperty('key');
		}
		expect(mutations).toStrictEqual({});
		expect(statesSeen.length).toBeGreaterThan(0);
		for (const state of statesSeen) expect(state).not.toContain(SECRET);
		expect(JSON.stringify(store.getState())).not.toContain(SECRET);
	});

	it('WHEN a key is created THEN nothing is logged or toasted that holds the secret, and nothing is toasted at all', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		server.use(
			http.post(CREATE_URL, () =>
				ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }),
			),
		);
		const spies = spyOnOutputs();

		const { result } = renderListAndCreate();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());
		await act(async () => {
			await result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read', 'write'],
			});
		});
		await waitFor(() => expect(result.current.list.apiKeys).toHaveLength(1));

		for (const spy of spies) {
			for (const call of spy.mock.calls) {
				expect(JSON.stringify(call)).not.toContain(SECRET);
			}
		}
		for (const method of TOAST_METHODS) {
			expect(toast[method]).not.toHaveBeenCalled();
		}
	});

	it('WHEN the create is in flight THEN isLoading is true, and false once it answers', async () => {
		answerList([[]]);
		let release!: () => void;
		const answered = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.post(CREATE_URL, async () => {
				await answered;
				return ok(CREATED, { status: HTTP_STATUS_CODES.CREATED });
			}),
		);

		const { result } = renderListAndCreate();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());
		expect(result.current.create.isLoading).toBe(false);

		let pending!: Promise<Result<CreatedApiKey>>;
		act(() => {
			pending = result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
		});
		expect(result.current.create.isLoading).toBe(true);

		await act(async () => {
			release();
			await pending;
		});
		expect(result.current.create.isLoading).toBe(false);
	});

	it('WHEN the account already holds an active key (429 TOO_MANY_API_KEYS) THEN its copy is toasted, the result fails and the list does not refetch', async () => {
		const list = answerList([[CREATED_AS_LISTED]]);
		server.use(
			http.post(CREATE_URL, () =>
				fail(
					HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
					'TOO_MANY_API_KEYS',
					'You can hold 1 unrevoked API key at a time.',
				),
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderListAndCreate();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<CreatedApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.create.createApiKey({
				name: 'Second',
				scopes: ['read'],
			});
		});
		await settle();

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'TOO_MANY_API_KEYS', isCap: true },
		});
		expect(toastError).toHaveBeenCalledExactlyOnceWith(
			'Revoke your current key to create a new one.',
		);
		expect(list.calls()).toBe(1);
		expect(result.current.create.isLoading).toBe(false);
	});

	it('WHEN keys are turned off (403 API_KEYS_DISABLED) and the caller handles that code THEN nothing is toasted and the list stays', async () => {
		const list = answerList([[REVOKED]]);
		server.use(
			http.post(CREATE_URL, () =>
				fail(
					HTTP_STATUS_CODES.FORBIDDEN,
					'API_KEYS_DISABLED',
					'API keys are turned off.',
				),
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderListAndCreate({
			handledCodes: ['API_KEYS_DISABLED'],
		});
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<CreatedApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
		});
		await settle();

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'API_KEYS_DISABLED' },
		});
		expect(toastError).not.toHaveBeenCalled();
		expect(result.current.list.apiKeys).toStrictEqual([REVOKED]);
		expect(list.calls()).toBe(1);
	});

	it('WHEN the create gets no answer THEN only the network toast shows, once', async () => {
		answerList([[]]);
		server.use(http.post(CREATE_URL, () => HttpResponse.error()));
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderListAndCreate();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<CreatedApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
		});

		expect(outcome).toMatchObject({ ok: false, error: { kind: 'network' } });
		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: expect.any(String),
		});
	});

	it('WHEN the hour-long limit answers 429 with Retry-After THEN the result carries the wait and the list does not refetch', async () => {
		const list = answerList([[]]);
		server.use(
			http.post(CREATE_URL, async () => {
				await delay(1);
				return fail(
					HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
					'TOO_MANY_REQUESTS',
					'Too many requests',
					{ headers: { 'Retry-After': '3600' } },
				);
			}),
		);

		const { result } = renderListAndCreate({
			handledCodes: ['TOO_MANY_REQUESTS'],
		});
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<CreatedApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
		});
		await settle();

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'TOO_MANY_REQUESTS', retryAfterSeconds: 3600 },
		});
		expect(list.calls()).toBe(1);
	});

	it('WHEN the create gets no answer for 30 s THEN it gives up as a lost answer, so whoever waits on it is released', async () => {
		answerList([[]]);
		server.use(http.post(CREATE_URL, () => new Promise<Response>(() => {})));
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderListAndCreate();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

		let outcome: Result<CreatedApiKey> | undefined;
		let pending!: Promise<Result<CreatedApiKey>>;
		act(() => {
			pending = result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
			void pending.then((settled) => {
				outcome = settled;
			});
		});
		await act(() => vi.advanceTimersByTimeAsync(29_999));
		expect(outcome).toBeUndefined();
		expect(result.current.create.isLoading).toBe(true);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1);
			await pending;
		});
		vi.useRealTimers();

		expect(outcome).toMatchObject({ ok: false, error: { kind: 'network' } });
		expect(result.current.create.isLoading).toBe(false);
		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: expect.any(String),
		});
	});

	it.each([
		[
			'a 500',
			() =>
				fail(
					HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
					'INTERNAL_ERROR',
					'Internal server error',
				),
		],
		['no answer', () => HttpResponse.error()],
	])(
		'WHEN the create gets %s THEN the list refetches, so a key it may have made shows',
		async (_what, respond) => {
			const list = answerList([[REVOKED], [CREATED_AS_LISTED, REVOKED]]);
			server.use(http.post(CREATE_URL, respond));

			const { result } = renderListAndCreate();
			await waitFor(() =>
				expect(result.current.list.apiKeys).toStrictEqual([REVOKED]),
			);
			await act(async () => {
				await result.current.create.createApiKey({
					name: 'Shop sync',
					scopes: ['read'],
				});
			});

			await waitFor(() =>
				expect(result.current.list.apiKeys).toStrictEqual([
					CREATED_AS_LISTED,
					REVOKED,
				]),
			);
			expect(list.calls()).toBe(2);
		},
	);

	it('WHEN the create is refused (400 VALIDATION_FAILED) THEN the list does not refetch: nothing was made', async () => {
		const list = answerList([[]]);
		server.use(
			http.post(CREATE_URL, () =>
				fail(
					HTTP_STATUS_CODES.BAD_REQUEST,
					'VALIDATION_FAILED',
					'Validation failed',
				),
			),
		);

		const { result } = renderListAndCreate({
			handledCodes: ['VALIDATION_FAILED'],
		});
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());
		await act(async () => {
			await result.current.create.createApiKey({
				name: 'Shop sync',
				scopes: ['read'],
			});
		});
		await settle();

		expect(list.calls()).toBe(1);
	});
});
