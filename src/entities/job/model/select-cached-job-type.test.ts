import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { selectCachedJobType } from './select-cached-job-type';
import { useDeadLetters } from './use-dead-letters';
import { useJob } from './use-job';
import { useJobs } from './use-jobs';

describe('selectCachedJobType', () => {
	it('WHEN the job details are cached THEN their type is returned', async () => {
		const charge = job({ type: 'CHARGE', status: 'RUNNING' });
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(charge.id)}`, () =>
				ok(charge),
			),
		);
		const { store, result } = renderHookWithProviders(() => useJob(charge.id));
		await waitFor(() => expect(result.current.job).toStrictEqual(charge));

		expect(selectCachedJobType(store.getState(), charge.id)).toBe('CHARGE');
	});

	it('WHEN only a later page of a jobs list holds the job THEN the row gives its type', async () => {
		const [first, batch] = [
			job(),
			job({ type: 'image.process', status: 'RUNNING' }),
		];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) =>
				new URL(request.url).searchParams.get('cursor') === 'c1'
					? ok(page([batch]))
					: ok(page([first], 'c1')),
			),
		);
		const { store, result } = renderHookWithProviders(() => useJobs());
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.jobs).toHaveLength(2));

		expect(selectCachedJobType(store.getState(), batch.id)).toBe(
			'image.process',
		);
	});

	it('WHEN only the dead letters hold the job THEN the row gives its type', async () => {
		const dead = job({ type: 'ai.enrich', status: 'DEAD_LETTERED' });
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () =>
				ok(page([dead])),
			),
		);
		const { store, result } = renderHookWithProviders(() => useDeadLetters());
		await waitFor(() => expect(result.current.jobs).toHaveLength(1));

		expect(selectCachedJobType(store.getState(), dead.id)).toBe('ai.enrich');
	});

	it('WHEN no cache holds the job THEN it is undefined', async () => {
		const other = job({ type: 'CHARGE' });
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([other]))),
		);
		const { store, result } = renderHookWithProviders(() => useJobs());
		await waitFor(() => expect(result.current.jobs).toHaveLength(1));

		expect(
			selectCachedJobType(store.getState(), crypto.randomUUID()),
		).toBeUndefined();
	});

	it('WHEN the job details failed to load THEN it is undefined', async () => {
		const id = crypto.randomUUID();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(id)}`, () =>
				fail(404, 'JOB_NOT_FOUND', 'Job not found'),
			),
		);
		const { store, result } = renderHookWithProviders(() => useJob(id));
		await waitFor(() => expect(result.current.error).not.toBeNull());

		expect(selectCachedJobType(store.getState(), id)).toBeUndefined();
	});
});
