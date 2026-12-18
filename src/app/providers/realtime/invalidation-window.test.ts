import { describe, expect, it, vi } from 'vitest';

import { type AppStore, makeStore } from '@/app/store';

import { DEAD_LETTERS_TAG, jobApi } from '@/entities/job';
import { pipelineApi } from '@/entities/pipeline';
import { productApi } from '@/entities/product';

import { LIST_TAG_ID } from '@/shared/api';
import { page } from '@/shared/api/msw';
import {
	INVALIDATION_BATCH_MS,
	LIST_MS_PER_LOADED_PAGE,
} from '@/shared/config';
import type { Page } from '@/shared/types';

import { fakeUuid, job, pipeline, product } from '@/__tests__/fixtures';

import { invalidationWindowFor } from './invalidation-window';

function loadedPages<TItem>(count: number, make: () => TItem) {
	return {
		pages: Array.from({ length: count }, (_, index): Page<TItem> =>
			page([make()], index + 1 < count ? String(index + 1) : null),
		),
		pageParams: Array.from({ length: count }, (_, index) =>
			index === 0 ? null : String(index),
		),
	};
}

async function cacheJobPages(store: AppStore, count: number) {
	await store.dispatch(
		jobApi.util.upsertQueryData('getJobs', {}, loadedPages(count, job)),
	);
}

async function cacheDeadLetterPages(store: AppStore, count: number) {
	await store.dispatch(
		jobApi.util.upsertQueryData(
			'getDeadLetters',
			{},
			loadedPages(count, () => job({ status: 'DEAD_LETTERED' })),
		),
	);
}

async function cachePipelinePages(store: AppStore, count: number) {
	await store.dispatch(
		pipelineApi.util.upsertQueryData(
			'getPipelines',
			{},
			loadedPages(count, pipeline),
		),
	);
}

async function cacheProductPages(store: AppStore, count: number) {
	const { pages, pageParams } = loadedPages(count, product);
	await store.dispatch(
		productApi.util.upsertQueryData(
			'getProducts',
			{},
			{
				pages: pages.map((loaded) => ({
					...loaded,
					total: count,
					receivedAt: Date.now(),
				})),
				pageParams,
			},
		),
	);
}

describe('invalidationWindowFor', () => {
	it('WHEN job pages are loaded THEN { Job, LIST_TAG_ID } waits LIST_MS_PER_LOADED_PAGE per page', async () => {
		const store = makeStore();
		await cacheJobPages(store, 4);

		const windowFor = invalidationWindowFor(store.getState);

		expect(windowFor({ type: 'Job', id: LIST_TAG_ID })).toBe(
			4 * LIST_MS_PER_LOADED_PAGE,
		);
	});

	it('WHEN job and dead-letter pages are loaded THEN each tag waits LIST_MS_PER_LOADED_PAGE per page of its own lists', async () => {
		const store = makeStore();
		await cacheJobPages(store, 2);
		await cacheDeadLetterPages(store, 3);

		const windowFor = invalidationWindowFor(store.getState);

		expect(windowFor({ type: 'Job', id: LIST_TAG_ID })).toBe(
			2 * LIST_MS_PER_LOADED_PAGE,
		);
		expect(windowFor(DEAD_LETTERS_TAG)).toBe(3 * LIST_MS_PER_LOADED_PAGE);
	});

	it('WHEN a products list on screen has loaded pages THEN { Product, LIST_TAG_ID } waits LIST_MS_PER_LOADED_PAGE per page', async () => {
		const store = makeStore();
		await cacheProductPages(store, 3);
		store.dispatch(productApi.endpoints.getProducts.initiate({}));

		const windowFor = invalidationWindowFor(store.getState);

		// RTK copies its subscriptions into the store every 500 ms.
		await vi.waitFor(
			() =>
				expect(windowFor({ type: 'Product', id: LIST_TAG_ID })).toBe(
					3 * LIST_MS_PER_LOADED_PAGE,
				),
			{ timeout: 3_000 },
		);
	});

	it('WHEN product pages are cached but no list on screen shows them THEN { Product, LIST_TAG_ID } waits INVALIDATION_BATCH_MS, as RTK drops them', async () => {
		const store = makeStore();
		await cacheProductPages(store, 3);

		const windowFor = invalidationWindowFor(store.getState);

		expect(windowFor({ type: 'Product', id: LIST_TAG_ID })).toBe(
			INVALIDATION_BATCH_MS,
		);
	});

	it('WHEN pipeline pages are loaded THEN { Pipeline, LIST_TAG_ID } waits LIST_MS_PER_LOADED_PAGE per page, and the job list its own', async () => {
		const store = makeStore();
		await cachePipelinePages(store, 3);
		await cacheJobPages(store, 2);

		const windowFor = invalidationWindowFor(store.getState);

		expect(windowFor({ type: 'Pipeline', id: LIST_TAG_ID })).toBe(
			3 * LIST_MS_PER_LOADED_PAGE,
		);
		expect(windowFor({ type: 'Job', id: LIST_TAG_ID })).toBe(
			2 * LIST_MS_PER_LOADED_PAGE,
		);
	});

	it('WHEN pages load after the window was made THEN a list tag gets the pages loaded when it is asked', async () => {
		const store = makeStore();
		const windowFor = invalidationWindowFor(store.getState);
		expect(windowFor({ type: 'Job', id: LIST_TAG_ID })).toBe(
			INVALIDATION_BATCH_MS,
		);

		await cacheJobPages(store, 5);

		expect(windowFor({ type: 'Job', id: LIST_TAG_ID })).toBe(
			5 * LIST_MS_PER_LOADED_PAGE,
		);
	});

	it.each([
		['a bare type', 'Job' as const],
		['a single job', { type: 'Job' as const, id: fakeUuid() }],
		['a single pipeline', { type: 'Pipeline' as const, id: fakeUuid() }],
		['the API key list', { type: 'ApiKey' as const, id: LIST_TAG_ID }],
	])(
		'WHEN the tag is %s THEN it waits INVALIDATION_BATCH_MS, whatever pages are loaded',
		async (_name, tag) => {
			const store = makeStore();
			await cacheJobPages(store, 4);
			await cachePipelinePages(store, 4);
			await cacheProductPages(store, 4);

			expect(invalidationWindowFor(store.getState)(tag)).toBe(
				INVALIDATION_BATCH_MS,
			);
		},
	);
});
