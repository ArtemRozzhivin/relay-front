import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { ErrorReportLink } from './get-error-report';
import { useGetErrorReport } from './use-get-error-report';

const JOB_ID = '4a7f0c2e-9b1d-4e3a-8c5f-6d2b1a0e9f8c';
const REPORT_PATH = API_ROUTES.JOBS.ERROR_REPORT(JOB_ID);

afterEach(() => {
	vi.restoreAllMocks();
});

describe('useGetErrorReport', () => {
	it('WHEN asked twice THEN each click asks the API for a fresh link (JOB-11)', async () => {
		let served = 0;
		server.use(
			http.get(`${apiUrl}${REPORT_PATH}`, () => {
				served += 1;
				return ok({
					url: `https://bucket.example.com/report-${served}.csv`,
					expiresAt: '2026-12-01T09:05:00.000Z',
				});
			}),
		);
		const { result } = renderHookWithProviders(() => useGetErrorReport());

		const links: (Result<ErrorReportLink> | null)[] = [];
		await act(async () => {
			links.push(await result.current.getErrorReport(JOB_ID));
			links.push(await result.current.getErrorReport(JOB_ID));
		});

		expect(served).toBe(2);
		expect(links.map((link) => link?.ok && link.data.url)).toStrictEqual([
			'https://bucket.example.com/report-1.csv',
			'https://bucket.example.com/report-2.csv',
		]);
	});

	it('WHEN the hook unmounts THEN the link leaves the cache at once', async () => {
		server.use(
			http.get(`${apiUrl}${REPORT_PATH}`, () =>
				ok({
					url: 'https://bucket.example.com/report.csv',
					expiresAt: '2026-12-01T09:05:00.000Z',
				}),
			),
		);
		const { result, store, unmount } = renderHookWithProviders(() =>
			useGetErrorReport(),
		);
		await act(async () => {
			await result.current.getErrorReport(JOB_ID);
		});
		expect(Object.keys(store.getState().api.queries)).toHaveLength(1);

		unmount();

		await waitFor(() =>
			expect(Object.keys(store.getState().api.queries)).toHaveLength(0),
		);
	});

	it('WHEN the report has expired and the caller handles it THEN no toast, and the Result carries ERROR_REPORT_NOT_FOUND', async () => {
		const error = vi.spyOn(toast, 'error');
		server.use(
			http.get(`${apiUrl}${REPORT_PATH}`, () =>
				fail(404, 'ERROR_REPORT_NOT_FOUND', 'Error report not found'),
			),
		);
		const { result } = renderHookWithProviders(() =>
			useGetErrorReport({ handledCodes: ['ERROR_REPORT_NOT_FOUND'] }),
		);

		let outcome: Result<ErrorReportLink> | null | undefined;
		await act(async () => {
			outcome = await result.current.getErrorReport(JOB_ID);
		});

		expect(outcome).toMatchObject({
			ok: false,
			error: { status: 404, code: 'ERROR_REPORT_NOT_FOUND' },
		});
		expect(error).not.toHaveBeenCalled();
	});

	it("WHEN the report has expired and the caller doesn't handle it THEN the expiry copy is toasted", async () => {
		const error = vi.spyOn(toast, 'error');
		server.use(
			http.get(`${apiUrl}${REPORT_PATH}`, () =>
				fail(404, 'ERROR_REPORT_NOT_FOUND', 'Error report not found'),
			),
		);
		const { result } = renderHookWithProviders(() => useGetErrorReport());

		await act(async () => {
			await result.current.getErrorReport(JOB_ID);
		});

		expect(error).toHaveBeenCalledExactlyOnceWith(
			"The error report has expired (they're kept 7 days).",
		);
	});

	it('WHEN Relay gives no answer THEN the network copy is toasted once, since no middleware sees queries', async () => {
		const error = vi.spyOn(toast, 'error');
		server.use(http.get(`${apiUrl}${REPORT_PATH}`, () => HttpResponse.error()));
		const { result } = renderHookWithProviders(() => useGetErrorReport());

		let outcome: Result<ErrorReportLink> | null | undefined;
		await act(async () => {
			outcome = await result.current.getErrorReport(JOB_ID);
		});

		expect(outcome?.ok).toBe(false);
		expect(error).toHaveBeenCalledExactlyOnceWith(
			"Can't reach Relay. Check your connection.",
		);
	});
});
