import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { Job } from './job';
import {
	selectLoadedDeadLetterPages,
	selectLoadedJobListPages,
} from './select-loaded-job-list-pages';
import { useDeadLetterCounts } from './use-dead-letter-counts';
import { useDeadLetters } from './use-dead-letters';
import { useJob } from './use-job';
import { useJobs } from './use-jobs';

type Store = ReturnType<typeof renderHookWithProviders>['store'];

function servePages(route: string, pages: Job[][], type?: string) {
	server.use(
		http.get(`${apiUrl}${route}`, ({ request }) => {
			const params = new URL(request.url).searchParams;
			if (params.get('type') !== (type ?? null)) return undefined;

			const index = Number(params.get('cursor') ?? 0);
			const next = index + 1 < pages.length ? String(index + 1) : null;
			return ok(page(pages[index], next));
		}),
	);
}

async function loadPages(
	result: { current: { jobs: Job[]; loadMore: () => void } },
	pages: Job[][],
) {
	await waitFor(() => expect(result.current.jobs).toStrictEqual(pages[0]));
	for (let loaded = 2; loaded <= pages.length; loaded += 1) {
		act(() => result.current.loadMore());
		await waitFor(() =>
			expect(result.current.jobs).toStrictEqual(pages.slice(0, loaded).flat()),
		);
	}
}

async function mountJobs(store: Store, pages: Job[][], type?: Job['type']) {
	servePages(API_ROUTES.JOBS.LIST, pages, type);
	const { result } = renderHookWithProviders(() => useJobs({ type }), {
		store,
	});
	await loadPages(result, pages);
}

async function mountDeadLetters(store: Store, pages: Job[][]) {
	servePages(API_ROUTES.JOBS.DEAD_LETTERS, pages);
	const { result } = renderHookWithProviders(() => useDeadLetters(), {
		store,
	});
	await loadPages(result, pages);
}

describe('selectLoadedJobListPages and selectLoadedDeadLetterPages', () => {
	it('WHEN no list is cached THEN both are 0', () => {
		const { store } = renderHookWithProviders(() => null);

		expect(selectLoadedJobListPages(store.getState())).toBe(0);
		expect(selectLoadedDeadLetterPages(store.getState())).toBe(0);
	});

	it('WHEN two jobs lists and the dead letters are loaded THEN each adds up the loaded pages of its own lists', async () => {
		const { store } = renderHookWithProviders(() => null);
		await mountJobs(store, [[job()], [job()]]);
		await mountJobs(store, [[job({ type: 'CHARGE' })]], 'CHARGE');
		const dead = () => job({ status: 'DEAD_LETTERED' });
		await mountDeadLetters(store, [[dead()], [dead()], [dead()], [dead()]]);

		expect(selectLoadedJobListPages(store.getState())).toBe(3);
		expect(selectLoadedDeadLetterPages(store.getState())).toBe(4);
	});

	it('WHEN dead-letter counts are cached beside the dead letters THEN each counts read adds one to the dead letters alone', async () => {
		const { store } = renderHookWithProviders(() => null);
		const dead = () => job({ status: 'DEAD_LETTERED' });
		await mountDeadLetters(store, [[dead()], [dead()]]);
		for (const filter of [{}, { type: 'image.process' as const }]) {
			const { result } = renderHookWithProviders(
				() => useDeadLetterCounts(filter),
				{ store },
			);
			await waitFor(() => expect(result.current.counts).toBeDefined());
		}

		expect(selectLoadedDeadLetterPages(store.getState())).toBe(4);
		expect(selectLoadedJobListPages(store.getState())).toBe(0);
	});

	it('WHEN only job details are cached THEN they count for nothing', async () => {
		const cached = job();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(cached.id)}`, () =>
				ok(cached),
			),
		);
		const { store, result } = renderHookWithProviders(() => useJob(cached.id));
		await waitFor(() => expect(result.current.job).toStrictEqual(cached));

		expect(selectLoadedJobListPages(store.getState())).toBe(0);
		expect(selectLoadedDeadLetterPages(store.getState())).toBe(0);
	});
});
