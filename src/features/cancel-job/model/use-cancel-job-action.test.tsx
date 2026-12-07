import { act } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { useCancelJobAction } from './use-cancel-job-action';

describe('useCancelJobAction', () => {
	it('WHEN cancel is called twice in the same tick THEN one request is sent', async () => {
		const queued = job({ status: 'QUEUED' });
		const posts: string[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CANCEL(queued.id)}`, () => {
				posts.push(queued.id);
				return ok(
					{
						...queued,
						status: 'CANCELLED',
						cancelRequested: true,
						updatedAt: '2026-12-01T09:00:03.000Z',
					},
					{ status: 202 },
				);
			}),
		);
		const { result } = renderHookWithProviders(() =>
			useCancelJobAction(queued),
		);

		await act(async () => {
			await Promise.all([result.current.cancel(), result.current.cancel()]);
		});

		expect(posts).toHaveLength(1);
		expect(result.current.job.status).toBe('CANCELLED');
	});
});
