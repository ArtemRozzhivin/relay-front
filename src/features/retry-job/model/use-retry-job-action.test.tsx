import { act } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { useRetryJobAction } from './use-retry-job-action';

describe('useRetryJobAction', () => {
	it('WHEN retry is called twice in the same tick THEN one request is sent', async () => {
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		const posts: string[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.RETRY(dead.id)}`, () => {
				posts.push(dead.id);
				return ok(
					{
						...dead,
						status: 'QUEUED',
						attempts: 0,
						error: null,
						startedAt: null,
						finishedAt: null,
						updatedAt: '2026-12-01T09:00:06.000Z',
					},
					{ status: 202 },
				);
			}),
		);
		const { result } = renderHookWithProviders(() => useRetryJobAction(dead));

		await act(async () => {
			await Promise.all([
				result.current.retry('resume'),
				result.current.retry('start'),
			]);
		});

		expect(posts).toHaveLength(1);
		expect(result.current.job.status).toBe('QUEUED');
		expect(result.current.pendingMode).toBeNull();
	});
});
