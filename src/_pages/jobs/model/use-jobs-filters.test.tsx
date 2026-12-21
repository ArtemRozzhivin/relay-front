import { act, waitFor } from '@testing-library/react';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import { jobsHref, ROUTING_PATH } from '@/shared/config';

import { renderHookWithProviders } from '@/__tests__/test-utils';

import { useJobsFilters } from './use-jobs-filters';

function renderFilters(searchParams: string) {
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const view = renderHookWithProviders(() => useJobsFilters(), {
		searchParams,
		onUrlUpdate,
	});
	const lastUrl = () => onUrlUpdate.mock.lastCall?.[0].searchParams.toString();
	return { ...view, lastUrl };
}

describe('useJobsFilters', () => {
	it('WHEN the URL holds a known status and type THEN both are the filters', () => {
		const { result } = renderFilters('?status=RUNNING&type=ai.enrich');

		expect(result.current.filters).toStrictEqual({
			status: 'RUNNING',
			type: 'ai.enrich',
		});
		expect(result.current.hasFilters).toBe(true);
	});

	it("WHEN the page opens from a link jobsHref built THEN its filters are the link's", () => {
		const href = new URL(
			jobsHref({ status: 'DEAD_LETTERED', type: 'image.process' }),
			'http://localhost',
		);
		const { result } = renderFilters(href.search);

		expect(href.pathname).toBe(ROUTING_PATH.JOBS);
		expect(result.current.filters).toStrictEqual({
			status: 'DEAD_LETTERED',
			type: 'image.process',
		});
	});

	it('WHEN the URL holds unknown values THEN they are dropped and there are no filters', () => {
		const { result } = renderFilters('?status=Running&type=import');

		expect(result.current.filters).toStrictEqual({
			status: undefined,
			type: undefined,
		});
		expect(result.current.hasFilters).toBe(false);
	});

	it('WHEN a status is set THEN the URL gets it next to the type', async () => {
		const { result, lastUrl } = renderFilters('?type=MOCK');

		await act(async () => {
			result.current.setStatus('CANCELLED');
		});

		await waitFor(() => expect(lastUrl()).toBe('type=MOCK&status=CANCELLED'));
		expect(result.current.filters).toStrictEqual({
			status: 'CANCELLED',
			type: 'MOCK',
		});
	});

	it('WHEN a type is set to null THEN it leaves the URL', async () => {
		const { result, lastUrl } = renderFilters('?status=QUEUED&type=CHARGE');

		await act(async () => {
			result.current.setType(null);
		});

		await waitFor(() => expect(lastUrl()).toBe('status=QUEUED'));
		expect(result.current.filters.type).toBeUndefined();
	});

	it('WHEN the filters are cleared THEN both leave the URL, an unknown value included', async () => {
		const { result, lastUrl } = renderFilters('?status=bogus&type=CHARGE');

		await act(async () => {
			result.current.clearFilters();
		});

		await waitFor(() => expect(lastUrl()).toBe(''));
		expect(result.current.hasFilters).toBe(false);
	});
});
