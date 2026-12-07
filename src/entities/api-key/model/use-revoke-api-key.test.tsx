import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import {
	API_ROUTES,
	HTTP_STATUS_CODES,
	NETWORK_ERROR_MESSAGE,
} from '@/shared/config';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { apiKey } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { ApiKey } from './api-key';
import { useGetApiKeys } from './use-get-api-keys';
import { useRevokeApiKey } from './use-revoke-api-key';

const LIST_URL = `${apiUrl}${API_ROUTES.API_KEYS.LIST}`;

const ACTIVE = apiKey({ name: 'Shop sync' });
const REVOKED_AT = '2026-12-02T09:30:00.000Z';
const ACTIVE_REVOKED = { ...ACTIVE, revokedAt: REVOKED_AT };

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

function renderListAndRevoke(options?: Parameters<typeof useRevokeApiKey>[0]) {
	return renderHookWithProviders(() => ({
		list: useGetApiKeys(),
		revoke: useRevokeApiKey(options),
	}));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

afterEach(() => {
	vi.restoreAllMocks();
});

describe('useRevokeApiKey', () => {
	it('WHEN a key is revoked THEN POST /api-keys/:id/revoke is sent, the result is the revoked key and the list refetches', async () => {
		const list = answerList([[ACTIVE], [ACTIVE_REVOKED]]);
		const revokedPaths: string[] = [];
		server.use(
			http.post(
				`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`,
				({ request }) => {
					revokedPaths.push(new URL(request.url).pathname);
					return ok(ACTIVE_REVOKED);
				},
			),
		);

		const { result } = renderListAndRevoke();
		await waitFor(() =>
			expect(result.current.list.apiKeys).toStrictEqual([ACTIVE]),
		);

		let outcome: Result<ApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.revoke.revokeApiKey({ id: ACTIVE.id });
		});

		expect(revokedPaths).toStrictEqual([API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)]);
		expect(outcome).toStrictEqual({ ok: true, data: ACTIVE_REVOKED });
		await waitFor(() =>
			expect(result.current.list.apiKeys).toStrictEqual([ACTIVE_REVOKED]),
		);
		expect(list.calls()).toBe(2);
	});

	it('WHEN a key already revoked is revoked again THEN the API answers 200 and the result is ok', async () => {
		answerList([[ACTIVE_REVOKED]]);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`, () =>
				ok(ACTIVE_REVOKED),
			),
		);

		const { result } = renderListAndRevoke();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<ApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.revoke.revokeApiKey({ id: ACTIVE.id });
		});

		expect(outcome).toStrictEqual({ ok: true, data: ACTIVE_REVOKED });
	});

	it('WHEN the key no longer exists (404 API_KEY_NOT_FOUND) THEN its copy is toasted, the result fails and the list does not refetch', async () => {
		const list = answerList([[ACTIVE]]);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`, () =>
				fail(
					HTTP_STATUS_CODES.NOT_FOUND,
					'API_KEY_NOT_FOUND',
					'API key not found',
				),
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderListAndRevoke();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<ApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.revoke.revokeApiKey({ id: ACTIVE.id });
		});
		await settle();

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'API_KEY_NOT_FOUND', status: HTTP_STATUS_CODES.NOT_FOUND },
		});
		expect(toastError).toHaveBeenCalledExactlyOnceWith(
			'This key no longer exists.',
		);
		expect(list.calls()).toBe(1);
	});

	it('WHEN the caller handles API_KEY_NOT_FOUND THEN nothing is toasted and the caller gets the code', async () => {
		answerList([[ACTIVE]]);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`, () =>
				fail(
					HTTP_STATUS_CODES.NOT_FOUND,
					'API_KEY_NOT_FOUND',
					'API key not found',
				),
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderListAndRevoke({
			handledCodes: ['API_KEY_NOT_FOUND'],
		});
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<ApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.revoke.revokeApiKey({ id: ACTIVE.id });
		});

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'API_KEY_NOT_FOUND' },
		});
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the revoke gets no answer THEN only the network toast shows, once, and the list does not refetch', async () => {
		const list = answerList([[ACTIVE]]);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`, () =>
				HttpResponse.error(),
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderListAndRevoke();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let outcome: Result<ApiKey> | undefined;
		await act(async () => {
			outcome = await result.current.revoke.revokeApiKey({ id: ACTIVE.id });
		});
		await settle();

		expect(outcome).toMatchObject({ ok: false, error: { kind: 'network' } });
		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: expect.any(String),
		});
		expect(list.calls()).toBe(1);
	});

	it('WHEN the revoke is in flight THEN isLoading is true, and false once it answers', async () => {
		answerList([[ACTIVE], [ACTIVE_REVOKED]]);
		let release!: () => void;
		const answered = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.post(
				`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`,
				async () => {
					await answered;
					return ok(ACTIVE_REVOKED);
				},
			),
		);

		const { result } = renderListAndRevoke();
		await waitFor(() => expect(result.current.list.apiKeys).toBeDefined());

		let pending!: Promise<Result<ApiKey>>;
		act(() => {
			pending = result.current.revoke.revokeApiKey({ id: ACTIVE.id });
		});
		await waitFor(() => expect(result.current.revoke.isLoading).toBe(true));

		await act(async () => {
			release();
			await pending;
		});
		await waitFor(() => expect(result.current.revoke.isLoading).toBe(false));
		await waitFor(() =>
			expect(result.current.list.apiKeys).toStrictEqual([ACTIVE_REVOKED]),
		);
	});
});
