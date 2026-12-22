import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ERROR_CODES, API_ROUTES } from '@/shared/config';
import { toast } from '@/shared/ui';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { jobApi } from '../api/job';
import type { Job } from './job';
import { useCancelJob } from './use-cancel-job';
import { useJob } from './use-job';
import { useJobAction } from './use-job-action';

const STALE_JOB_CODES: readonly string[] = [
	API_ERROR_CODES.JOB_ALREADY_FINISHED,
];

const LATEST = '2026-12-01T09:00:09.000Z';

afterEach(() => {
	vi.restoreAllMocks();
});

function useCancelAction(subject: Job) {
	const { cancelJob } = useCancelJob();
	const action = useJobAction<'cancel'>(subject, STALE_JOB_CODES);
	return {
		...action,
		cancel: () => action.run('cancel', () => cancelJob(subject.id)),
	};
}

function refuseCancel(subject: Job) {
	server.use(
		http.post(`${apiUrl}${API_ROUTES.JOBS.CANCEL(subject.id)}`, () =>
			fail(409, 'JOB_ALREADY_FINISHED', 'The job has already finished'),
		),
	);
}

function holdFirstRead(subject: Job, answer: Job) {
	let release!: () => void;
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(subject.id)}`, async () => {
			reads.push(subject.id);
			if (reads.length === 1) await held;
			return ok(answer);
		}),
	);
	return { reads, release };
}

describe('useJobAction', () => {
	it('WHEN a stale refusal subscribes a row to its job THEN its first read is the only one, and a final event during it still refetches once it lands', async () => {
		vi.spyOn(toast, 'error');
		const running = job({ status: 'RUNNING' });
		const finished: Job = {
			...running,
			status: 'SUCCEEDED',
			finishedAt: LATEST,
			updatedAt: LATEST,
		};
		refuseCancel(running);
		const { reads, release } = holdFirstRead(running, finished);
		const { result, store } = renderHookWithProviders(() =>
			useCancelAction(running),
		);

		await act(async () => {
			await result.current.cancel();
		});
		await waitFor(() => expect(reads).toHaveLength(1));
		act(() => {
			store.dispatch(
				jobApi.util.invalidateTags([{ type: 'Job', id: running.id }]),
			);
		});
		release();

		await waitFor(() => expect(reads).toHaveLength(2));
		await waitFor(() => expect(result.current.job.status).toBe('SUCCEEDED'));
	});

	it('WHEN the page already holds the job and an action is refused as stale THEN the job is read again', async () => {
		vi.spyOn(toast, 'error');
		const running = job({ status: 'RUNNING' });
		const finished: Job = {
			...running,
			status: 'SUCCEEDED',
			finishedAt: LATEST,
			updatedAt: LATEST,
		};
		refuseCancel(running);
		const reads: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(running.id)}`, () => {
				reads.push(running.id);
				return ok(reads.length === 1 ? running : finished);
			}),
		);
		const { result } = renderHookWithProviders(() => {
			const page = useJob(running.id);
			return { page, action: useCancelAction(running) };
		});
		await waitFor(() => expect(result.current.page.job).toBeDefined());

		await act(async () => {
			await result.current.action.cancel();
		});

		await waitFor(() => expect(reads).toHaveLength(2));
		await waitFor(() =>
			expect(result.current.action.job.status).toBe('SUCCEEDED'),
		);
	});
});
