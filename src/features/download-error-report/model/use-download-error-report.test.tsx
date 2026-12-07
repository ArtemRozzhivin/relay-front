import { act } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { useDownloadErrorReport } from './use-download-error-report';

describe('useDownloadErrorReport', () => {
	it('WHEN download is called twice in the same tick THEN one link is asked for and opened', async () => {
		const assign = vi.fn();
		vi.stubGlobal('location', { ...window.location, assign });
		const imported = job({ type: 'import.csv', status: 'SUCCEEDED' });
		const reads: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.ERROR_REPORT(imported.id)}`, () => {
				reads.push(imported.id);
				return ok({
					url: 'https://bucket.example.com/report.csv',
					expiresAt: '2026-12-01T09:05:00.000Z',
				});
			}),
		);
		const { result } = renderHookWithProviders(() =>
			useDownloadErrorReport(imported.id),
		);

		await act(async () => {
			await Promise.all([result.current.download(), result.current.download()]);
		});

		expect(reads).toHaveLength(1);
		expect(assign).toHaveBeenCalledExactlyOnceWith(
			'https://bucket.example.com/report.csv',
		);
	});
});
