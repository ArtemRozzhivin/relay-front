import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES } from '@/shared/config';

import { adminApiKey } from '@/__tests__/fixtures';
import { inSequence } from '@/__tests__/sequence';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { apiKeyApi, type GetAdminApiKeysArgs } from '../api/api-key';
import type { AdminApiKey } from './get-admin-api-keys';
import { useGetAdminApiKeys } from './use-get-admin-api-keys';

const ADMIN_LIST_URL = `${apiUrl}${API_ROUTES.ADMIN.API_KEYS.LIST}`;

const BOB = {
	id: '0f6f0c1e-7d3a-4b8e-9a51-2c4d6e8f0a1b',
	email: 'bob@example.com',
};
const NEWEST = adminApiKey({ name: 'Bob sync', owner: BOB });
const OLDER = adminApiKey({
	name: 'Old sync',
	owner: BOB,
	revokedAt: '2026-11-30T08:00:00.000Z',
});

type Answer = { items: AdminApiKey[]; nextCursor: string | null };

function answerAdminList(answers: Answer[]): {
	queries: () => URLSearchParams[];
} {
	const queries: URLSearchParams[] = [];
	const next = inSequence(answers);
	server.use(
		http.get(ADMIN_LIST_URL, ({ request }) => {
			const query = new URL(request.url).searchParams;
			const answer = next();
			queries.push(query);
			return ok(page(answer.items, answer.nextCursor));
		}),
	);
	return { queries: () => queries };
}

function renderList(args?: GetAdminApiKeysArgs | null) {
	return renderHookWithProviders(() => useGetAdminApiKeys(args));
}

describe('useGetAdminApiKeys', () => {
	it('WHEN filtered by email and status THEN GET /admin/api-keys gets both, exactly, and no cursor', async () => {
		const list = answerAdminList([{ items: [NEWEST], nextCursor: null }]);

		const { result } = renderList({ email: BOB.email, status: 'active' });

		await waitFor(() => expect(result.current.apiKeys).toStrictEqual([NEWEST]));
		expect(Object.fromEntries(list.queries()[0])).toStrictEqual({
			email: BOB.email,
			status: 'active',
		});
	});

	it('WHEN no filter is set THEN the query string is empty: no blank email or status', async () => {
		const list = answerAdminList([{ items: [NEWEST], nextCursor: null }]);

		const { result } = renderList({ email: undefined, status: undefined });

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(list.queries()[0].toString()).toBe('');
	});

	it('WHEN the args are null THEN nothing is asked for, and Load more and Retry stay quiet', async () => {
		const list = answerAdminList([{ items: [NEWEST], nextCursor: null }]);

		const { result } = renderList(null);
		act(() => {
			result.current.loadMore();
			result.current.refetch();
		});
		await new Promise((resolve) => setTimeout(resolve, 30));

		expect(list.queries()).toHaveLength(0);
		expect(result.current).toMatchObject({
			apiKeys: [],
			isLoading: false,
			error: null,
		});
	});

	it('WHEN Load more is pressed THEN the next page asks with the cursor and the same filters, and the rows add up', async () => {
		const list = answerAdminList([
			{ items: [NEWEST], nextCursor: 'cursor-2' },
			{ items: [OLDER], nextCursor: null },
		]);

		const { result } = renderList({ email: BOB.email });
		await waitFor(() => expect(result.current.hasMore).toBe(true));

		act(() => {
			result.current.loadMore();
		});

		await waitFor(() =>
			expect(result.current.apiKeys).toStrictEqual([NEWEST, OLDER]),
		);
		expect(Object.fromEntries(list.queries()[1])).toStrictEqual({
			email: BOB.email,
			cursor: 'cursor-2',
		});
		expect(result.current.hasMore).toBe(false);
	});

	it('WHEN the admin list is invalidated THEN it refetches; the seller list tag leaves it alone', async () => {
		const list = answerAdminList([{ items: [NEWEST], nextCursor: null }]);

		const { result, store } = renderList();
		await waitFor(() => expect(result.current.apiKeys).toHaveLength(1));

		act(() => {
			store.dispatch(
				apiKeyApi.util.invalidateTags([{ type: 'ApiKey', id: 'LIST' }]),
			);
		});
		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(list.queries()).toHaveLength(1);

		act(() => {
			store.dispatch(
				apiKeyApi.util.invalidateTags([{ type: 'ApiKey', id: 'ADMIN_LIST' }]),
			);
		});
		await waitFor(() => expect(list.queries()).toHaveLength(2));
	});

	it('WHEN the viewer is not an admin (403 FORBIDDEN) THEN the error carries the access copy and there are no rows', async () => {
		server.use(
			http.get(ADMIN_LIST_URL, () =>
				fail(HTTP_STATUS_CODES.FORBIDDEN, 'FORBIDDEN', 'Forbidden'),
			),
		);

		const { result } = renderList();

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error).toMatchObject({
			code: 'FORBIDDEN',
			message: "You don't have access to this page.",
		});
		expect(result.current.apiKeys).toStrictEqual([]);
		expect(result.current.isLoading).toBe(false);
	});
});
