import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import type { JobStatus, JobType } from '@/entities/job/@x/billing';

import { api, type InvalidationTag } from '@/shared/api';
import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { settle } from '@/__tests__/async';
import { BILLING_STATES, job, jobUpdatedEvent } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { refreshBillingOnJobEvent } from './refresh-billing-on-job-event';
import { useGetBilling } from './use-get-billing';

const BILLING: InvalidationTag[] = ['Billing'];

const FINAL: JobStatus[] = ['SUCCEEDED', 'DEAD_LETTERED', 'CANCELLED'];

const NOT_FINAL: JobStatus[] = ['QUEUED', 'RUNNING'];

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

async function mountBilling() {
	let reads = 0;
	server.use(
		http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () => {
			reads += 1;
			return ok(BILLING_STATES.freeNeverSubscribed);
		}),
	);
	const rendered = renderHookWithProviders(() => useGetBilling(), {
		preloadedState: signedInState(),
	});
	await waitFor(() => expect(rendered.result.current.billing).toBeDefined());
	return { ...rendered, reads: () => reads };
}

describe('refreshBillingOnJobEvent', () => {
	it.each(
		FINAL.flatMap((status) =>
			(
				[
					['MOCK', []],
					['CHARGE', []],
					['import.csv', BILLING],
					['image.process', []],
					['ai.enrich', BILLING],
					['pipeline.finalize', []],
					[undefined, BILLING],
				] as const
			).map(
				([cachedType, expected]) => [status, cachedType, expected] as const,
			),
		),
	)(
		'WHEN a %s event comes for a job the cache knows as %s THEN %j',
		(status, cachedType, expected) => {
			expect(
				refreshBillingOnJobEvent(eventFor(status), cachedType),
			).toStrictEqual(expected);
		},
	);

	it.each(
		NOT_FINAL.flatMap((status) =>
			EVERY_CACHED_TYPE.map((cachedType) => [status, cachedType] as const),
		),
	)(
		'WHEN a %s event comes for a job the cache knows as %s THEN no tag',
		(status, cachedType) => {
			expect(
				refreshBillingOnJobEvent(eventFor(status), cachedType),
			).toStrictEqual([]);
		},
	);

	it('WHEN the event itself names its type THEN that type decides over the cached one', () => {
		const succeeded = eventFor('SUCCEEDED');

		expect(
			refreshBillingOnJobEvent({ ...succeeded, type: 'MOCK' }, 'ai.enrich'),
		).toStrictEqual([]);
		expect(
			refreshBillingOnJobEvent({ ...succeeded, type: 'ai.enrich' }, undefined),
		).toStrictEqual(BILLING);
	});

	it('WHEN the event’s status is one this build doesn’t know THEN no tag', () => {
		const event = {
			...eventFor('SUCCEEDED'),
			status: 'PAUSED' as unknown as JobStatus,
		};

		expect(refreshBillingOnJobEvent(event, 'import.csv')).toStrictEqual([]);
	});

	it('WHEN an AI batch succeeds and its tags are invalidated THEN the billing on screen is read again', async () => {
		const { store, reads } = await mountBilling();
		const tags = refreshBillingOnJobEvent(
			eventFor('SUCCEEDED', 'ai.enrich'),
			'ai.enrich',
		);

		store.dispatch(api.util.invalidateTags(tags));

		await waitFor(() => expect(reads()).toBe(2));
	});

	it('WHEN an image batch succeeds and its tags are invalidated THEN the billing on screen is not read again', async () => {
		const { store, reads } = await mountBilling();
		const tags = refreshBillingOnJobEvent(
			eventFor('SUCCEEDED', 'image.process'),
			'image.process',
		);

		store.dispatch(api.util.invalidateTags(tags));
		await act(settle);

		expect(reads()).toBe(1);
	});

	it('WHEN it runs on a burst of 100 SUCCEEDED events THEN it sends no request itself', async () => {
		const { reads } = await mountBilling();

		for (let i = 0; i < 100; i += 1) {
			refreshBillingOnJobEvent(eventFor('SUCCEEDED'), undefined);
		}
		await act(settle);

		expect(reads()).toBe(1);
	});
});
