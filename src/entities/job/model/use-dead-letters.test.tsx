import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { DeadLetterFilter } from './dead-letter-filter';
import { useDeadLetters } from './use-dead-letters';

describe('useDeadLetters', () => {
	it('WHEN filtered by type, reason and dates THEN each is sent once, the offsets as %2B (FAIL-01)', async () => {
		const urls: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, ({ request }) => {
				urls.push(request.url);
				return ok(page([]));
			}),
		);
		const filter: DeadLetterFilter = {
			type: 'ai.enrich',
			errorCode: 'ATTEMPTS_EXHAUSTED',
			deadLetteredFrom: '2026-12-01T00:00:00+02:00',
			deadLetteredTo: '2026-12-02T00:00:00+02:00',
		};

		const { result } = renderHookWithProviders(() =>
			useDeadLetters(filter, { limit: 50 }),
		);

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(urls).toHaveLength(1);
		expect(new URL(urls[0]).search).toBe(
			'?type=ai.enrich&errorCode=ATTEMPTS_EXHAUSTED' +
				'&deadLetteredFrom=2026-12-01T00%3A00%3A00%2B02%3A00' +
				'&deadLetteredTo=2026-12-02T00%3A00%3A00%2B02%3A00&limit=50',
		);
	});

	it("WHEN loadMore is called THEN the cursor is sent with the same filters and rows keep the API's oldest-dead-first order (X-LIST-02)", async () => {
		const [oldest, older, newest] = [
			job({ status: 'DEAD_LETTERED', finishedAt: '2026-12-01T08:00:00.000Z' }),
			job({ status: 'DEAD_LETTERED', finishedAt: '2026-12-01T09:00:00.000Z' }),
			job({ status: 'DEAD_LETTERED', finishedAt: '2026-12-01T10:00:00.000Z' }),
		];
		const searches: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, ({ request }) => {
				const url = new URL(request.url);
				searches.push(url.search);
				return url.searchParams.has('cursor')
					? ok(page([newest]))
					: ok(page([oldest, older], 'c1'));
			}),
		);
		const { result } = renderHookWithProviders(() =>
			useDeadLetters({ type: 'image.process' }),
		);
		await waitFor(() => expect(result.current.jobs).toHaveLength(2));

		act(() => {
			result.current.loadMore();
		});

		await waitFor(() =>
			expect(result.current.jobs).toStrictEqual([oldest, older, newest]),
		);
		expect(result.current.hasMore).toBe(false);
		expect(searches).toStrictEqual([
			'?type=image.process',
			'?type=image.process&cursor=c1',
		]);
	});
});
