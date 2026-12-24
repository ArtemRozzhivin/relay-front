import type { JSX } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Job, useJob } from '@/entities/job';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import { toast } from '@/shared/ui';

import { job, jobOfEachType } from '@/__tests__/fixtures';
import { inSequence } from '@/__tests__/sequence';
import { renderWithProviders } from '@/__tests__/test-utils';

import { CancelJobButton } from './cancel-job-button';

const LATER = '2026-12-01T09:00:03.000Z';
const LATEST = '2026-12-01T09:00:09.000Z';

afterEach(() => {
	vi.restoreAllMocks();
});

function answerCancel(subject: Job, answer: () => Response) {
	const posts: string[] = [];
	server.use(
		http.post(`${apiUrl}${API_ROUTES.JOBS.CANCEL(subject.id)}`, () => {
			posts.push(subject.id);
			return answer();
		}),
	);
	return posts;
}

function answerGet(subject: Job, answers: Job[]) {
	const reads: Job[] = [];
	const next = inSequence(answers);
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(subject.id)}`, () => {
			const answer = next();
			reads.push(answer);
			return ok(answer);
		}),
	);
	return reads;
}

function JobDetails({ id }: { id: string }): JSX.Element | null {
	const { job: current } = useJob(id);
	return current ? <CancelJobButton job={current} /> : null;
}

describe('CancelJobButton: when it shows', () => {
	it.each(
		(['SUCCEEDED', 'DEAD_LETTERED', 'CANCELLED'] as const).map((status) => [
			status,
		]),
	)('WHEN the job is %s THEN nothing renders', (status) => {
		const { container } = renderWithProviders(
			<CancelJobButton job={job({ status })} />,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it.each((['QUEUED', 'RUNNING'] as const).map((status) => [status]))(
		'WHEN a pipeline.finalize job is %s THEN nothing renders',
		(status) => {
			const { container } = renderWithProviders(
				<CancelJobButton job={job({ type: 'pipeline.finalize', status })} />,
			);

			expect(container).toBeEmptyDOMElement();
		},
	);

	it('WHEN a CHARGE has committed its effect THEN nothing renders, not even Stopping…', () => {
		const committed = job({
			type: 'CHARGE',
			status: 'QUEUED',
			effectCommitted: true,
		});
		const { container, rerender } = renderWithProviders(
			<CancelJobButton job={committed} />,
		);
		expect(container).toBeEmptyDOMElement();

		rerender(<CancelJobButton job={{ ...committed, cancelRequested: true }} />);

		expect(container).toBeEmptyDOMElement();
	});

	it.each(
		jobOfEachType('QUEUED')
			.concat(jobOfEachType('RUNNING'))
			.filter((subject) => subject.type !== 'pipeline.finalize')
			.map((subject) => [subject.type, subject.status, subject]),
	)(
		'WHEN a %s job is %s and not asked to stop THEN Cancel is offered',
		(_type, _status, subject) => {
			renderWithProviders(<CancelJobButton job={subject} />);

			expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
		},
	);

	it('WHEN a cancel was requested and the job is not final THEN Stopping… shows, aria-disabled, instead of Cancel', () => {
		renderWithProviders(
			<CancelJobButton
				job={job({ status: 'RUNNING', cancelRequested: true })}
			/>,
		);

		expect(screen.getByRole('button', { name: 'Stopping…' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		expect(
			screen.queryByRole('button', { name: 'Cancel' }),
		).not.toBeInTheDocument();
	});
});

describe('CancelJobButton: cancelling', () => {
	it('WHEN Cancel is clicked THEN the button shows Stopping…, aria-disabled, until the answer, and a double click sends one request', async () => {
		const user = userEvent.setup();
		const queued = job({ status: 'QUEUED' });
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const posts: string[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CANCEL(queued.id)}`, async () => {
				posts.push(queued.id);
				await held;
				return ok(
					{
						...queued,
						status: 'CANCELLED',
						cancelRequested: true,
						updatedAt: LATER,
					},
					{ status: 202 },
				);
			}),
		);
		renderWithProviders(<CancelJobButton job={queued} />);

		await user.dblClick(screen.getByRole('button', { name: 'Cancel' }));

		const stopping = screen.getByRole('button', { name: 'Stopping…' });
		expect(stopping).toHaveAttribute('aria-disabled', 'true');
		expect(stopping).toHaveAttribute('aria-busy', 'true');
		release();
		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Stopping…' }),
			).not.toBeInTheDocument(),
		);
		expect(posts).toHaveLength(1);
	});

	it('WHEN Cancel is pressed from the keyboard THEN focus stays on it while it reads Stopping…, which a status region reads out, and a second press sends nothing', async () => {
		const user = userEvent.setup();
		const running = job({ type: 'import.csv', status: 'RUNNING' });
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const posts: string[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CANCEL(running.id)}`, async () => {
				posts.push(running.id);
				await held;
				return ok(
					{ ...running, cancelRequested: true, updatedAt: LATER },
					{ status: 202 },
				);
			}),
		);
		renderWithProviders(<CancelJobButton job={running} />);
		const status = screen.getByRole('status');
		expect(status).toBeEmptyDOMElement();
		await user.tab();

		await user.keyboard('{Enter}');

		const stopping = screen.getByRole('button', { name: 'Stopping…' });
		expect(stopping).toBeEnabled();
		expect(stopping).toHaveFocus();
		expect(status).toHaveTextContent('Stopping…');
		await user.keyboard('{Enter}');
		release();
		await waitFor(() => expect(status).toBeEmptyDOMElement());
		expect(stopping).toHaveFocus();
		expect(stopping).toHaveAttribute('aria-disabled', 'true');
		await user.click(stopping);
		expect(posts).toHaveLength(1);
	});

	it('WHEN the answer is CANCELLED THEN "Job cancelled." is shown and the button goes, though the row passed in is still QUEUED', async () => {
		const user = userEvent.setup();
		const success = vi.spyOn(toast, 'success');
		const queued = job({ status: 'QUEUED' });
		answerCancel(queued, () =>
			ok(
				{
					...queued,
					status: 'CANCELLED',
					cancelRequested: true,
					updatedAt: LATER,
				},
				{ status: 202 },
			),
		);
		const { container } = renderWithProviders(<CancelJobButton job={queued} />);

		await user.click(screen.getByRole('button', { name: 'Cancel' }));

		await waitFor(() => expect(container).toBeEmptyDOMElement());
		expect(success).toHaveBeenCalledExactlyOnceWith('Job cancelled.');
	});

	it('WHEN a running import is asked to stop THEN Stopping… stays and the safe-point copy is shown', async () => {
		const user = userEvent.setup();
		const info = vi.spyOn(toast, 'info');
		const running = job({ type: 'import.csv', status: 'RUNNING' });
		answerCancel(running, () =>
			ok(
				{ ...running, cancelRequested: true, updatedAt: LATER },
				{ status: 202 },
			),
		);
		renderWithProviders(<CancelJobButton job={running} />);

		await user.click(screen.getByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(info).toHaveBeenCalledExactlyOnceWith(
				'Stopping at the next safe point.',
			),
		);
		expect(screen.getByRole('button', { name: 'Stopping…' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		expect(
			screen.queryByRole('button', { name: 'Cancel' }),
		).not.toBeInTheDocument();
	});

	it('WHEN a running AI batch, which has no safe point, is asked to stop THEN Stopping… stays and the copy says it finishes first', async () => {
		const user = userEvent.setup();
		const info = vi.spyOn(toast, 'info');
		const running = job({ type: 'ai.enrich', status: 'RUNNING' });
		answerCancel(running, () =>
			ok(
				{ ...running, cancelRequested: true, updatedAt: LATER },
				{ status: 202 },
			),
		);
		renderWithProviders(<CancelJobButton job={running} />);

		await user.click(screen.getByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(info).toHaveBeenCalledExactlyOnceWith(
				"This step can't stop midway, so it will finish first.",
			),
		);
		expect(screen.getByRole('button', { name: 'Stopping…' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
	});

	it('WHEN the answer says the CHARGE has committed its effect THEN the copy says it will finish, and neither Cancel nor Stopping… shows', async () => {
		const user = userEvent.setup();
		const info = vi.spyOn(toast, 'info');
		const queued = job({ type: 'CHARGE', status: 'QUEUED' });
		answerCancel(queued, () =>
			ok(
				{
					...queued,
					cancelRequested: true,
					effectCommitted: true,
					updatedAt: LATER,
				},
				{ status: 202 },
			),
		);
		const { container } = renderWithProviders(<CancelJobButton job={queued} />);

		await user.click(screen.getByRole('button', { name: 'Cancel' }));

		await waitFor(() => expect(container).toBeEmptyDOMElement());
		expect(info).toHaveBeenCalledExactlyOnceWith(
			'The charge has already gone through, so this job will finish instead of stopping.',
		);
	});
});

describe('CancelJobButton: refusals', () => {
	it('WHEN the session ends while the cancel is out THEN the aborted request toasts nothing', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const queued = job({ status: 'QUEUED' });
		const posts: string[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CANCEL(queued.id)}`, () => {
				posts.push(queued.id);
				return new Promise<Response>(() => {});
			}),
		);
		const { store } = renderWithProviders(<CancelJobButton job={queued} />);

		await user.click(screen.getByRole('button', { name: 'Cancel' }));
		await waitFor(() => expect(posts).toHaveLength(1));
		act(() => {
			store.dispatch(api.util.resetApiState());
		});

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Cancel' })).toHaveAttribute(
				'aria-busy',
				'false',
			),
		);
		expect(error).not.toHaveBeenCalled();
	});

	it('WHEN the API answers 409 JOB_ALREADY_FINISHED THEN its copy is shown, the job is fetched once and the button goes', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const running = job({ status: 'RUNNING' });
		answerCancel(running, () =>
			fail(409, 'JOB_ALREADY_FINISHED', 'The job has already finished'),
		);
		const reads = answerGet(running, [
			{
				...running,
				status: 'SUCCEEDED',
				finishedAt: LATEST,
				updatedAt: LATEST,
			},
		]);
		const { container } = renderWithProviders(
			<CancelJobButton job={running} />,
		);

		await user.click(screen.getByRole('button', { name: 'Cancel' }));

		await waitFor(() => expect(container).toBeEmptyDOMElement());
		expect(error).toHaveBeenCalledExactlyOnceWith(
			'This job has already finished.',
		);
		expect(reads).toHaveLength(1);
	});

	it('WHEN the page already holds the job and the cancel answers 409 THEN the job is fetched again rather than read from the cache', async () => {
		const user = userEvent.setup();
		const running = job({ status: 'RUNNING' });
		answerCancel(running, () =>
			fail(409, 'JOB_ALREADY_FINISHED', 'The job has already finished'),
		);
		const reads = answerGet(running, [
			running,
			{
				...running,
				status: 'DEAD_LETTERED',
				finishedAt: LATEST,
				updatedAt: LATEST,
			},
		]);
		renderWithProviders(<JobDetails id={running.id} />);

		await user.click(await screen.findByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Cancel' }),
			).not.toBeInTheDocument(),
		);
		expect(reads).toHaveLength(2);
	});

	it('WHEN the API answers 404 JOB_NOT_FOUND THEN its copy is shown and the job is fetched again, so the page can show its not-found state', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const queued = job({ status: 'QUEUED' });
		answerCancel(queued, () => fail(404, 'JOB_NOT_FOUND', 'Job not found'));
		const reads: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(queued.id)}`, () => {
				reads.push(queued.id);
				return fail(404, 'JOB_NOT_FOUND', 'Job not found');
			}),
		);
		renderWithProviders(<CancelJobButton job={queued} />);

		await user.click(screen.getByRole('button', { name: 'Cancel' }));

		await waitFor(() => expect(reads).toHaveLength(1));
		expect(error).toHaveBeenCalledExactlyOnceWith(
			"This job doesn't exist, or isn't yours.",
		);
	});

	it('WHEN the API answers 409 JOB_NOT_CANCELLABLE THEN its copy is shown and nothing is refetched', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const queued = job({ status: 'QUEUED' });
		answerCancel(queued, () =>
			fail(409, 'JOB_NOT_CANCELLABLE', 'This job cannot be cancelled'),
		);
		const reads = answerGet(queued, [queued]);
		renderWithProviders(<CancelJobButton job={queued} />);

		await user.click(screen.getByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled(),
		);
		expect(error).toHaveBeenCalledExactlyOnceWith(
			"This step can't be cancelled.",
		);
		expect(reads).toHaveLength(0);
	});

	it('WHEN the cancel hits the rate limit THEN the wait copy is shown, and Cancel keeps focus but sends nothing for the wait', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const queued = job({ status: 'QUEUED' });
		const posts = answerCancel(queued, () =>
			fail(429, 'TOO_MANY_REQUESTS', 'ThrottlerException: Too Many Requests', {
				headers: { 'Retry-After': '30' },
			}),
		);
		renderWithProviders(<CancelJobButton job={queued} />);
		await user.tab();
		await user.keyboard('{Enter}');

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				'Too many requests — try again in 30 s.',
			),
		);
		const cancel = screen.getByRole('button', { name: 'Cancel' });
		expect(cancel).toHaveAttribute('aria-disabled', 'true');
		expect(cancel).toBeEnabled();
		expect(cancel).toHaveFocus();
		await user.keyboard('{Enter}');
		await user.click(cancel);
		expect(posts).toHaveLength(1);
	});
});
