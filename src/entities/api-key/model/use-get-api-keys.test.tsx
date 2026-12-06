import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, fail, ok, server, TEST_REQUEST_ID } from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES } from '@/shared/config';

import { apiKey } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { apiKeyApi } from '../api/api-key';
import { useGetApiKeys } from './use-get-api-keys';

const LIST_URL = `${apiUrl}${API_ROUTES.API_KEYS.LIST}`;

const NEWEST = apiKey({
	name: 'Shop sync',
	createdAt: '2026-12-03T10:00:00.000Z',
});
const OLDER = apiKey({
	name: 'Old script',
	createdAt: '2026-11-20T08:00:00.000Z',
	lastUsedAt: '2026-11-25T08:00:00.000Z',
	revokedAt: '2026-11-30T08:00:00.000Z',
});

function answerList(answers: (typeof NEWEST)[][]): { calls: () => number } {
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

describe('useGetApiKeys', () => {
	it('WHEN the list is on its way THEN it is loading and the keys are unknown, not empty', () => {
		answerList([[NEWEST]]);

		const { result } = renderHookWithProviders(() => useGetApiKeys());

		expect(result.current.isLoading).toBe(true);
		expect(result.current.apiKeys).toBeUndefined();
		expect(result.current.error).toBeNull();
	});

	it('WHEN GET /api-keys answers a plain array, newest first, revoked included THEN the hook gives it in that order', async () => {
		answerList([[NEWEST, OLDER]]);

		const { result } = renderHookWithProviders(() => useGetApiKeys());

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(result.current.apiKeys).toStrictEqual([NEWEST, OLDER]);
		expect(result.current.error).toBeNull();
	});

	it('WHEN the account has no keys THEN the list is empty, not undefined', async () => {
		answerList([[]]);

		const { result } = renderHookWithProviders(() => useGetApiKeys());

		await waitFor(() => expect(result.current.apiKeys).toStrictEqual([]));
		expect(result.current.isLoading).toBe(false);
	});

	it('WHEN the list fails THEN the error is a RelayError with its reference and the keys stay unknown', async () => {
		server.use(
			http.get(LIST_URL, () =>
				fail(
					HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
					'INTERNAL_ERROR',
					'Internal server error',
				),
			),
		);

		const { result } = renderHookWithProviders(() => useGetApiKeys());

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error).toMatchObject({
			kind: 'api',
			code: 'INTERNAL_ERROR',
			requestId: TEST_REQUEST_ID,
		});
		expect(result.current.apiKeys).toBeUndefined();
		expect(result.current.isLoading).toBe(false);
	});

	it('WHEN the API is unreachable THEN the error is a network RelayError', async () => {
		server.use(http.get(LIST_URL, () => HttpResponse.error()));

		const { result } = renderHookWithProviders(() => useGetApiKeys());

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error?.kind).toBe('network');
	});

	it('WHEN refetch is called after a failure THEN the list loads, and refetch returns no promise', async () => {
		let calls = 0;
		server.use(
			http.get(LIST_URL, () => {
				calls += 1;
				return calls === 1
					? fail(
							HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
							'INTERNAL_ERROR',
							'Internal server error',
						)
					: ok([NEWEST]);
			}),
		);

		const { result } = renderHookWithProviders(() => useGetApiKeys());
		await waitFor(() => expect(result.current.error).not.toBeNull());

		let returned: unknown = 'not called';
		act(() => {
			returned = result.current.refetch();
		});

		expect(returned).toBeUndefined();
		await waitFor(() => expect(result.current.apiKeys).toStrictEqual([NEWEST]));
		expect(result.current.error).toBeNull();
	});

	it('WHEN the list refetches with keys loaded THEN the loaded keys stay and it is not "loading"', async () => {
		const list = answerList([[NEWEST], [NEWEST, OLDER]]);

		const { result, store } = renderHookWithProviders(() => useGetApiKeys());
		await waitFor(() => expect(result.current.apiKeys).toStrictEqual([NEWEST]));

		act(() => {
			store.dispatch(
				apiKeyApi.util.invalidateTags([{ type: 'ApiKey', id: 'LIST' }]),
			);
		});

		expect(result.current.isLoading).toBe(false);
		expect(result.current.apiKeys).toStrictEqual([NEWEST]);
		await waitFor(() =>
			expect(result.current.apiKeys).toStrictEqual([NEWEST, OLDER]),
		);
		expect(list.calls()).toBe(2);
	});

	it('WHEN one listed key is invalidated by id THEN the list refetches', async () => {
		const list = answerList([
			[NEWEST],
			[{ ...NEWEST, revokedAt: OLDER.revokedAt }],
		]);

		const { result, store } = renderHookWithProviders(() => useGetApiKeys());
		await waitFor(() => expect(result.current.apiKeys).toStrictEqual([NEWEST]));

		act(() => {
			store.dispatch(
				apiKeyApi.util.invalidateTags([{ type: 'ApiKey', id: NEWEST.id }]),
			);
		});

		await waitFor(() =>
			expect(result.current.apiKeys?.[0]?.revokedAt).toBe(OLDER.revokedAt),
		);
		expect(list.calls()).toBe(2);
	});

	it('WHEN a key the list does not hold is invalidated, or the admin list THEN the list does not refetch', async () => {
		const list = answerList([[NEWEST]]);

		const { result, store } = renderHookWithProviders(() => useGetApiKeys());
		await waitFor(() => expect(result.current.apiKeys).toStrictEqual([NEWEST]));

		act(() => {
			store.dispatch(
				apiKeyApi.util.invalidateTags([
					{ type: 'ApiKey', id: OLDER.id },
					{ type: 'ApiKey', id: 'ADMIN_LIST' },
				]),
			);
		});

		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(list.calls()).toBe(1);
	});
});
