import { act, screen } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { applyJobEvent, AttemptsLabel, type Job } from '@/entities/job';

import { apiUrl, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import { EmptyState } from '@/shared/ui';

import { job, jobUpdatedEvent } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { JobsTable } from './jobs-table';

vi.mock('@/entities/job', async (importOriginal) => {
	const original = await importOriginal<typeof import('@/entities/job')>();
	return { ...original, AttemptsLabel: vi.fn(original.AttemptsLabel) };
});

const rowsRendered = (): string[] =>
	vi
		.mocked(AttemptsLabel)
		.mock.calls.map(([{ job: shown }]) => (shown as Job).id);

describe('JobRow', () => {
	it('WHEN a socket event patches one row THEN that row renders again and the others do not', async () => {
		const jobs = [
			job({ status: 'RUNNING' }),
			job({ status: 'RUNNING' }),
			job({ status: 'RUNNING' }),
		];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page(jobs))),
		);
		const { store } = renderWithProviders(
			<JobsTable emptyState={<EmptyState title="No jobs yet" />} />,
		);
		await screen.findAllByText('Mock job');
		vi.mocked(AttemptsLabel).mockClear();

		act(() => {
			store.dispatch(
				applyJobEvent(
					jobUpdatedEvent(jobs[1], {
						attempts: 2,
						updatedAt: new Date(
							Date.parse(jobs[1].updatedAt) + 1_000,
						).toISOString(),
					}),
				),
			);
		});

		expect(await screen.findByText('2 of 5')).toBeInTheDocument();
		expect(new Set(rowsRendered())).toStrictEqual(new Set([jobs[1].id]));
	});
});
