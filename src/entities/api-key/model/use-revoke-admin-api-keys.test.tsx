import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES } from '@/shared/config';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { LOST_ANSWERS } from '@/__tests__/api-keys';
import { settle } from '@/__tests__/async';
import { adminApiKey, apiKey } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type {
	RevokeAdminApiKeysRequest,
	RevokeAdminApiKeysResult,
} from './revoke-admin-api-keys';
import { useGetAdminApiKeys } from './use-get-admin-api-keys';
import { useGetApiKeys } from './use-get-api-keys';
import { useRevokeAdminApiKeys } from './use-revoke-admin-api-keys';

const ADMIN_LIST_URL = `${apiUrl}${API_ROUTES.ADMIN.API_KEYS.LIST}`;
const REVOKE_URL = `${apiUrl}${API_ROUTES.ADMIN.API_KEYS.REVOKE}`;
const OWN_LIST_URL = `${apiUrl}${API_ROUTES.API_KEYS.LIST}`;

function countGets(url: string, answer: unknown): () => number {
	let calls = 0;
	server.use(
		http.get(url, () => {
			calls += 1;
			return ok(answer);
		}),
	);
	return () => calls;
}

function answerRevoke(
	respond: () => Response = () => ok({ matched: 2, revoked: 2 }),
): { bodies: () => unknown[] } {
	const bodies: unknown[] = [];
	server.use(
		http.post(REVOKE_URL, async ({ request }) => {
			bodies.push(await request.json());
			return respond();
		}),
	);
	return { bodies: () => bodies };
}

function renderWithLists(
	options?: Parameters<typeof useRevokeAdminApiKeys>[0],
) {
	return renderHookWithProviders(() => ({
		adminList: useGetAdminApiKeys(),
		ownList: useGetApiKeys(),
		revoke: useRevokeAdminApiKeys(options),
	}));
}

async function send(
	revoke: ReturnType<typeof useRevokeAdminApiKeys>,
	request: RevokeAdminApiKeysRequest,
): Promise<Result<RevokeAdminApiKeysResult> | undefined> {
	let outcome: Result<RevokeAdminApiKeysResult> | undefined;
	await act(async () => {
		outcome = await revoke.revokeAdminApiKeys(request);
	});
	return outcome;
}

const REFUSAL_CODES = ['VALIDATION_FAILED', 'FORBIDDEN', 'TOO_MANY_REQUESTS'];

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe('useRevokeAdminApiKeys', () => {
	it('WHEN a dry run is sent THEN the body is the email and dryRun: true, the result is the count, and no list refetches', async () => {
		const adminGets = countGets(ADMIN_LIST_URL, page([adminApiKey()]));
		const ownGets = countGets(OWN_LIST_URL, [apiKey()]);
		const revoke = answerRevoke(() => ok({ matched: 3, revoked: 0 }));

		const { result } = renderWithLists();
		await waitFor(() =>
			expect(result.current.adminList.apiKeys).toHaveLength(1),
		);
		await waitFor(() => expect(result.current.ownList.apiKeys).toBeDefined());

		const outcome = await send(result.current.revoke, {
			email: 'bob@example.com',
			dryRun: true,
		});
		await settle();

		expect(revoke.bodies()).toStrictEqual([
			{ email: 'bob@example.com', dryRun: true },
		]);
		expect(outcome).toStrictEqual({
			ok: true,
			data: { matched: 3, revoked: 0 },
		});
		expect(adminGets()).toBe(1);
		expect(ownGets()).toBe(1);
	});

	it("WHEN a real revoke succeeds THEN the admin list and the viewer's own key list both refetch", async () => {
		const adminGets = countGets(ADMIN_LIST_URL, page([adminApiKey()]));
		const ownGets = countGets(OWN_LIST_URL, [apiKey()]);
		answerRevoke(() => ok({ matched: 2, revoked: 2 }));

		const { result } = renderWithLists();
		await waitFor(() =>
			expect(result.current.adminList.apiKeys).toHaveLength(1),
		);
		await waitFor(() => expect(result.current.ownList.apiKeys).toBeDefined());

		await send(result.current.revoke, { dryRun: false });

		await waitFor(() => expect(adminGets()).toBe(2));
		await waitFor(() => expect(ownGets()).toBe(2));
	});

	it('WHEN every account is meant THEN the body has no email key at all', async () => {
		const revoke = answerRevoke();

		const { result } = renderHookWithProviders(() => useRevokeAdminApiKeys());
		await send(result.current, { dryRun: false });

		expect(revoke.bodies()).toStrictEqual([{ dryRun: false }]);
	});

	it('WHEN an empty email is given THEN it is sent as is, never dropped into an every-account revoke', async () => {
		const revoke = answerRevoke(() =>
			fail(
				HTTP_STATUS_CODES.BAD_REQUEST,
				'VALIDATION_FAILED',
				'Request validation failed',
				{ details: ['email: Invalid email address'] },
			),
		);

		const { result } = renderHookWithProviders(() =>
			useRevokeAdminApiKeys({ handledCodes: ['VALIDATION_FAILED'] }),
		);
		const outcome = await send(result.current, { email: '', dryRun: false });

		expect(revoke.bodies()).toStrictEqual([{ email: '', dryRun: false }]);
		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'VALIDATION_FAILED' },
		});
	});

	it.each([
		[
			'400 VALIDATION_FAILED',
			() =>
				fail(
					HTTP_STATUS_CODES.BAD_REQUEST,
					'VALIDATION_FAILED',
					'Request validation failed',
				),
		],
		[
			'403 FORBIDDEN',
			() => fail(HTTP_STATUS_CODES.FORBIDDEN, 'FORBIDDEN', 'Forbidden'),
		],
		[
			'429 TOO_MANY_REQUESTS',
			() =>
				fail(
					HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
					'TOO_MANY_REQUESTS',
					'Too many requests; retry after the seconds in Retry-After',
					{ headers: { 'Retry-After': '42' } },
				),
		],
	])(
		'WHEN a real revoke is refused with %s THEN no list refetches',
		async (_, respond) => {
			const adminGets = countGets(ADMIN_LIST_URL, page([adminApiKey()]));
			const ownGets = countGets(OWN_LIST_URL, []);
			answerRevoke(respond);

			const { result } = renderWithLists({ handledCodes: REFUSAL_CODES });
			await waitFor(() =>
				expect(result.current.adminList.apiKeys).toHaveLength(1),
			);
			await waitFor(() => expect(result.current.ownList.apiKeys).toBeDefined());

			await send(result.current.revoke, { dryRun: false });
			await settle();

			expect(adminGets()).toBe(1);
			expect(ownGets()).toBe(1);
		},
	);

	it.each(LOST_ANSWERS)(
		'WHEN the answer to a real revoke is lost (%s) THEN both lists refetch, as the keys may be revoked',
		async (_, respond) => {
			const adminGets = countGets(ADMIN_LIST_URL, page([adminApiKey()]));
			const ownGets = countGets(OWN_LIST_URL, [apiKey()]);
			answerRevoke(respond);

			const { result } = renderWithLists();
			await waitFor(() =>
				expect(result.current.adminList.apiKeys).toHaveLength(1),
			);
			await waitFor(() => expect(result.current.ownList.apiKeys).toBeDefined());

			const outcome = await send(result.current.revoke, { dryRun: false });

			expect(outcome?.ok).toBe(false);
			await waitFor(() => expect(adminGets()).toBe(2));
			await waitFor(() => expect(ownGets()).toBe(2));
		},
	);

	it('WHEN a real revoke gets no answer for 30 s THEN it gives up as a lost answer, so the dialog waiting on it is released and both lists refetch', async () => {
		const adminGets = countGets(ADMIN_LIST_URL, page([adminApiKey()]));
		const ownGets = countGets(OWN_LIST_URL, [apiKey()]);
		server.use(http.post(REVOKE_URL, () => new Promise<Response>(() => {})));

		const { result } = renderWithLists();
		await waitFor(() =>
			expect(result.current.adminList.apiKeys).toHaveLength(1),
		);
		await waitFor(() => expect(result.current.ownList.apiKeys).toBeDefined());
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

		let outcome: Result<RevokeAdminApiKeysResult> | undefined;
		let pending!: Promise<Result<RevokeAdminApiKeysResult>>;
		act(() => {
			pending = result.current.revoke.revokeAdminApiKeys({ dryRun: false });
			void pending.then((settled) => {
				outcome = settled;
			});
		});
		await act(() => vi.advanceTimersByTimeAsync(29_999));
		expect(outcome).toBeUndefined();
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1);
			await pending;
		});
		vi.useRealTimers();

		expect(outcome).toMatchObject({ ok: false, error: { kind: 'network' } });
		await waitFor(() => expect(adminGets()).toBe(2));
		await waitFor(() => expect(ownGets()).toBe(2));
	});

	it('WHEN the answer to a dry run is lost THEN no list refetches', async () => {
		const adminGets = countGets(ADMIN_LIST_URL, page([adminApiKey()]));
		const ownGets = countGets(OWN_LIST_URL, [apiKey()]);
		answerRevoke(() => HttpResponse.error());

		const { result } = renderWithLists();
		await waitFor(() =>
			expect(result.current.adminList.apiKeys).toHaveLength(1),
		);
		await waitFor(() => expect(result.current.ownList.apiKeys).toBeDefined());

		await send(result.current.revoke, { dryRun: true });
		await settle();

		expect(adminGets()).toBe(1);
		expect(ownGets()).toBe(1);
	});

	it('WHEN the rate limit answers 429 with Retry-After and the caller handles it THEN nothing is toasted and the wait comes back', async () => {
		answerRevoke(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too many requests; retry after the seconds in Retry-After',
				{ headers: { 'Retry-After': '42' } },
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderHookWithProviders(() =>
			useRevokeAdminApiKeys({ handledCodes: ['TOO_MANY_REQUESTS'] }),
		);
		const outcome = await send(result.current, { dryRun: true });

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'TOO_MANY_REQUESTS', retryAfterSeconds: 42 },
		});
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN an unhandled error comes back THEN it is toasted with the reference', async () => {
		answerRevoke(() =>
			fail(
				HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
				'INTERNAL_ERROR',
				'Internal server error',
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { result } = renderHookWithProviders(() => useRevokeAdminApiKeys());
		await send(result.current, { dryRun: true });

		expect(toastError).toHaveBeenCalledExactlyOnceWith(
			expect.stringMatching(/^Something went wrong\. Reference: /),
		);
	});
});
