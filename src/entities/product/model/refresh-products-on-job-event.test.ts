import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import type { JobStatus, JobType } from '@/entities/job/@x/product';

import { api, type InvalidationTag } from '@/shared/api';
import { apiUrl, ok, pageWithTotal, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { settle } from '@/__tests__/async';
import { job, jobUpdatedEvent, product } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { refreshProductsOnJobEvent } from './refresh-products-on-job-event';
import { useProducts } from './use-products';

const PRODUCTS_LIST: InvalidationTag[] = [{ type: 'Product', id: 'LIST' }];

const NOT_SUCCEEDED: JobStatus[] = [
	'QUEUED',
	'RUNNING',
	'DEAD_LETTERED',
	'CANCELLED',
];

const EVERY_CACHED_TYPE: (JobType | undefined)[] = [
	'MOCK',
	'CHARGE',
	'import.csv',
	'image.process',
	'ai.enrich',
	'pipeline.finalize',
	undefined,
];

const eventFor = (status: JobStatus, type: JobType = 'import.csv') =>
	jobUpdatedEvent(job({ type, status }));

function mountTwoProductPages() {
	const cursor = btoa(JSON.stringify({ sku: 'MUG-001' }));
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			return url.searchParams.has('cursor')
				? ok(pageWithTotal([product({ sku: 'TEE-204' })], null, 2))
				: ok(pageWithTotal([product({ sku: 'MUG-001' })], cursor, 2));
		}),
	);
	const rendered = renderHookWithProviders(() => useProducts(), {
		preloadedState: signedInState(),
	});
	return { ...rendered, searches };
}

async function loadTwoProductPages() {
	const mounted = mountTwoProductPages();
	await waitFor(() => expect(mounted.result.current.hasMore).toBe(true));
	act(() => mounted.result.current.loadMore());
	await waitFor(() => expect(mounted.result.current.products).toHaveLength(2));
	return mounted;
}

describe('refreshProductsOnJobEvent', () => {
	it.each<[JobType | undefined, InvalidationTag[]]>([
		['MOCK', []],
		['CHARGE', []],
		['import.csv', PRODUCTS_LIST],
		['image.process', PRODUCTS_LIST],
		['ai.enrich', PRODUCTS_LIST],
		['pipeline.finalize', []],
		[undefined, PRODUCTS_LIST],
	])(
		'WHEN a SUCCEEDED event comes for a job the cache knows as %s THEN %j',
		(cachedType, expected) => {
			expect(
				refreshProductsOnJobEvent(eventFor('SUCCEEDED'), cachedType),
			).toStrictEqual(expected);
		},
	);

	it.each(
		NOT_SUCCEEDED.flatMap((status) =>
			EVERY_CACHED_TYPE.map((cachedType) => [status, cachedType] as const),
		),
	)(
		'WHEN a %s event comes for a job the cache knows as %s THEN no tag',
		(status, cachedType) => {
			expect(
				refreshProductsOnJobEvent(eventFor(status), cachedType),
			).toStrictEqual([]);
		},
	);

	it('WHEN the event itself names its type THEN that type decides, as it would once the API sends it', () => {
		const succeeded = eventFor('SUCCEEDED');

		expect(
			refreshProductsOnJobEvent({ ...succeeded, type: 'MOCK' }, undefined),
		).toStrictEqual([]);
		expect(
			refreshProductsOnJobEvent({ ...succeeded, type: 'ai.enrich' }, undefined),
		).toStrictEqual(PRODUCTS_LIST);
	});

	it('WHEN the event’s status is one this build doesn’t know THEN no tag', () => {
		const event = {
			...eventFor('SUCCEEDED'),
			status: 'PAUSED' as unknown as JobStatus,
		};

		expect(refreshProductsOnJobEvent(event, 'import.csv')).toStrictEqual([]);
	});

	it('WHEN an import succeeds and its tags are invalidated THEN the products list on screen refetches every loaded page', async () => {
		const { store, searches } = await loadTwoProductPages();
		const tags = refreshProductsOnJobEvent(
			eventFor('SUCCEEDED', 'import.csv'),
			'import.csv',
		);

		store.dispatch(api.util.invalidateTags(tags));

		await waitFor(() => expect(searches).toHaveLength(4));
		await act(settle);
		expect(searches.slice(2)).toStrictEqual(searches.slice(0, 2));
	});

	it('WHEN a pipeline’s summary step succeeds and its tags are invalidated THEN the products list on screen sends nothing', async () => {
		const { store, searches } = await loadTwoProductPages();
		const tags = refreshProductsOnJobEvent(
			eventFor('SUCCEEDED', 'pipeline.finalize'),
			'pipeline.finalize',
		);

		store.dispatch(api.util.invalidateTags(tags));
		await act(settle);

		expect(searches).toHaveLength(2);
	});

	it('WHEN a MOCK job succeeds and its tags are invalidated THEN the products list on screen sends nothing', async () => {
		const { store, searches } = await loadTwoProductPages();
		const tags = refreshProductsOnJobEvent(
			eventFor('SUCCEEDED', 'MOCK'),
			'MOCK',
		);

		store.dispatch(api.util.invalidateTags(tags));
		await act(settle);

		expect(searches).toHaveLength(2);
	});

	it('WHEN it runs on a burst of 100 SUCCEEDED events THEN it sends no request itself', async () => {
		const { searches } = await loadTwoProductPages();

		for (let i = 0; i < 100; i += 1) {
			refreshProductsOnJobEvent(eventFor('SUCCEEDED'), undefined);
		}
		await act(settle);

		expect(searches).toHaveLength(2);
	});
});
