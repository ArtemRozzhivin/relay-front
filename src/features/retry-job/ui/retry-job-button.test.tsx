import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Job } from '@/entities/job';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import { toast } from '@/shared/ui';

import { job, jobOfEachType } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { ImportRetryWarning } from './import-retry-warning';
import { RetryJobButton } from './retry-job-button';

const LATER = '2026-12-01T09:00:06.000Z';
const CAP_MESSAGE =
	'At most 3 CSV import jobs can be unfinished at once; try again when one of them finishes';
const WARNING =
	'This pipeline failed before its batches started. Retrying the import saves the products but starts no batches.';

afterEach(() => {
	vi.restoreAllMocks();
});

function requeued(dead: Job): Job {
	return {
		...dead,
		status: 'QUEUED',
		attempts: 0,
		error: null,
		result: null,
		progress: null,
		startedAt: null,
		finishedAt: null,
		updatedAt: LATER,
	} as Job;
}

function answerRetry(
	dead: Job,
	answer: () => Response = () => ok(requeued(dead), { status: 202 }),
) {
	const searches: string[] = [];
	server.use(
		http.post(`${apiUrl}${API_ROUTES.JOBS.RETRY(dead.id)}`, ({ request }) => {
			searches.push(new URL(request.url).search);
			return answer();
		}),
	);
	return searches;
}

function countGets(subject: Job, answer: Job) {
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(subject.id)}`, () => {
			reads.push(subject.id);
			return ok(answer);
		}),
	);
	return reads;
}

describe('RetryJobButton: when it shows', () => {
	it.each(
		(['QUEUED', 'RUNNING', 'SUCCEEDED', 'CANCELLED'] as const).map((status) => [
			status,
		]),
	)('WHEN the job is %s THEN nothing renders', (status) => {
		const { container } = renderWithProviders(
			<RetryJobButton job={job({ type: 'import.csv', status })} />,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it.each(
		jobOfEachType('DEAD_LETTERED')
			.filter((subject) => subject.type !== 'import.csv')
			.map((subject) => [subject.type, subject]),
	)(
		'WHEN a dead-lettered %s job renders THEN Retry is offered and Start over is not',
		(_type, subject) => {
			renderWithProviders(<RetryJobButton job={subject} />);

			expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
			expect(
				screen.queryByRole('button', { name: 'Start over' }),
			).not.toBeInTheDocument();
		},
	);

	it('WHEN a dead-lettered import renders THEN Retry and a secondary Start over are offered', () => {
		renderWithProviders(
			<RetryJobButton
				job={job({ type: 'import.csv', status: 'DEAD_LETTERED' })}
			/>,
		);

		expect(screen.getByRole('button', { name: 'Retry' })).toHaveAttribute(
			'data-variant',
			'solid',
		);
		expect(screen.getByRole('button', { name: 'Start over' })).toHaveAttribute(
			'data-variant',
			'outline',
		);
	});

	it('WHEN the variant is compact, as in a list row THEN both buttons step back to small outlines', () => {
		renderWithProviders(
			<RetryJobButton
				job={job({ type: 'import.csv', status: 'DEAD_LETTERED' })}
				variant="compact"
			/>,
		);

		for (const name of ['Retry', 'Start over']) {
			const button = screen.getByRole('button', { name });
			expect(button).toHaveAttribute('data-variant', 'outline');
			expect(button).toHaveAttribute('data-size', 'sm');
		}
	});
});

describe('RetryJobButton: retrying', () => {
	it('WHEN Retry is clicked THEN it resumes (no query), both buttons are disabled until the answer, and a double click sends one request', async () => {
		const user = userEvent.setup();
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const searches: string[] = [];
		server.use(
			http.post(
				`${apiUrl}${API_ROUTES.JOBS.RETRY(dead.id)}`,
				async ({ request }) => {
					searches.push(new URL(request.url).search);
					await held;
					return ok(requeued(dead), { status: 202 });
				},
			),
		);
		const { container } = renderWithProviders(<RetryJobButton job={dead} />);

		await user.dblClick(screen.getByRole('button', { name: 'Retry' }));

		const retrying = screen.getByRole('button', { name: 'Retrying…' });
		expect(retrying).toHaveAttribute('aria-disabled', 'true');
		expect(retrying).toHaveAttribute('aria-busy', 'true');
		expect(screen.getByRole('button', { name: 'Start over' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		release();
		await waitFor(() => expect(container).toBeEmptyDOMElement());
		expect(searches).toStrictEqual(['']);
	});

	it('WHEN Start over is pressed from the keyboard THEN focus stays on it while it reads Starting over…, which a status region reads out', async () => {
		const user = userEvent.setup();
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.RETRY(dead.id)}`, async () => {
				await held;
				return fail(500, 'INTERNAL_ERROR', 'Internal server error');
			}),
		);
		vi.spyOn(toast, 'error');
		renderWithProviders(<RetryJobButton job={dead} />);
		const status = screen.getByRole('status');
		expect(status).toBeEmptyDOMElement();
		await user.tab();
		await user.tab();

		await user.keyboard('{Enter}');

		const startingOver = screen.getByRole('button', {
			name: 'Starting over…',
		});
		expect(startingOver).toHaveFocus();
		expect(status).toHaveTextContent('Starting over…');
		release();
		await waitFor(() => expect(status).toBeEmptyDOMElement());
		expect(screen.getByRole('button', { name: 'Start over' })).toHaveFocus();
	});

	it('WHEN the retry is accepted THEN "Queued to run again." is shown and the buttons go, though the row passed in is still DEAD_LETTERED', async () => {
		const user = userEvent.setup();
		const success = vi.spyOn(toast, 'success');
		const dead = job({ type: 'MOCK', status: 'DEAD_LETTERED' });
		answerRetry(dead);
		const { container } = renderWithProviders(<RetryJobButton job={dead} />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		await waitFor(() => expect(container).toBeEmptyDOMElement());
		expect(success).toHaveBeenCalledExactlyOnceWith(
			'Queued to run again.',
			undefined,
		);
	});

	it('WHEN Start over is clicked on an import THEN the request carries from=start and the start-over copy is shown', async () => {
		const user = userEvent.setup();
		const success = vi.spyOn(toast, 'success');
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		const searches = answerRetry(dead);
		renderWithProviders(<RetryJobButton job={dead} />);

		await user.click(screen.getByRole('button', { name: 'Start over' }));

		await waitFor(() =>
			expect(success).toHaveBeenCalledExactlyOnceWith(
				'Queued to start over from the first row.',
				undefined,
			),
		);
		expect(searches).toStrictEqual(['?from=start']);
	});

	it.each(['ai.enrich', 'image.process'] as const)(
		"WHEN a %s batch of a pipeline is retried THEN the copy says a finished pipeline's status and summary won't change",
		async (type) => {
			const user = userEvent.setup();
			const success = vi.spyOn(toast, 'success');
			const dead = job({
				type,
				status: 'DEAD_LETTERED',
				pipelineId: crypto.randomUUID(),
			});
			answerRetry(dead);
			renderWithProviders(<RetryJobButton job={dead} />);

			await user.click(screen.getByRole('button', { name: 'Retry' }));

			await waitFor(() =>
				expect(success).toHaveBeenCalledExactlyOnceWith(
					'Queued to run again.',
					{
						description:
							"If its pipeline has already finished, the products update but the pipeline's status and summary stay as they are.",
					},
				),
			);
		},
	);
});

describe('RetryJobButton: the warning', () => {
	it('WHEN a warning is given THEN Retry opens it, Back sends nothing, and only "Retry anyway" sends the retry', async () => {
		const user = userEvent.setup();
		const dead = job({
			type: 'import.csv',
			status: 'DEAD_LETTERED',
			pipelineId: crypto.randomUUID(),
		});
		const searches = answerRetry(dead);
		const { container } = renderWithProviders(
			<RetryJobButton job={dead} warning={WARNING} />,
		);

		await user.click(screen.getByRole('button', { name: 'Retry' }));
		const dialog = screen.getByRole('dialog', { name: 'Retry this job?' });
		expect(within(dialog).getByText(WARNING)).toBeInTheDocument();
		await user.click(within(dialog).getByRole('button', { name: 'Back' }));

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(searches).toHaveLength(0);

		await user.click(screen.getByRole('button', { name: 'Retry' }));
		await user.click(
			within(screen.getByRole('dialog')).getByRole('button', {
				name: 'Retry anyway',
			}),
		);

		await waitFor(() => expect(container).toBeEmptyDOMElement());
		expect(searches).toStrictEqual(['']);
	});

	it('WHEN the warning dialog opens THEN the warning, link included, is its accessible description, read with its title', async () => {
		const user = userEvent.setup();
		const dead = job({
			type: 'import.csv',
			status: 'DEAD_LETTERED',
			pipelineId: crypto.randomUUID(),
		});
		renderWithProviders(
			<RetryJobButton
				job={dead}
				warning={<ImportRetryWarning kind="pipeline-failed" />}
			/>,
		);

		await user.click(screen.getByRole('button', { name: 'Start over' }));

		const dialog = screen.getByRole('dialog', {
			name: 'Start this import over?',
		});
		expect(dialog).toHaveAccessibleDescription(
			"This import's pipeline failed, so retrying saves the products but starts no batches. Start a new import instead.",
		);
		expect(
			within(dialog).getByRole('link', { name: 'Start a new import' }),
		).toBeInTheDocument();
	});

	it('WHEN "Retry anyway" is confirmed THEN focus goes back to the button while it reads Retrying…, and once the buttons go, to the control before them', async () => {
		const user = userEvent.setup();
		const dead = job({
			type: 'import.csv',
			status: 'DEAD_LETTERED',
			pipelineId: crypto.randomUUID(),
		});
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.RETRY(dead.id)}`, async () => {
				await held;
				return ok(requeued(dead), { status: 202 });
			}),
		);
		renderWithProviders(
			<div>
				<a href="#job">Import job</a>
				<RetryJobButton job={dead} warning={WARNING} />
			</div>,
		);

		await user.click(screen.getByRole('button', { name: 'Retry' }));
		await user.click(
			within(screen.getByRole('dialog')).getByRole('button', {
				name: 'Retry anyway',
			}),
		);

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Retrying…' })).toHaveFocus(),
		);
		release();
		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Import job' })).toHaveFocus(),
		);
	});

	it('WHEN a warning is given THEN Start over asks too, and its confirmation sends from=start', async () => {
		const user = userEvent.setup();
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		const searches = answerRetry(dead);
		renderWithProviders(
			<RetryJobButton
				job={dead}
				warning={<a href="/imports/new">Start a new import</a>}
			/>,
		);

		await user.click(screen.getByRole('button', { name: 'Start over' }));
		const dialog = screen.getByRole('dialog', {
			name: 'Start this import over?',
		});
		expect(
			within(dialog).getByRole('link', { name: 'Start a new import' }),
		).toBeInTheDocument();
		expect(searches).toHaveLength(0);

		await user.click(
			within(dialog).getByRole('button', { name: 'Start over anyway' }),
		);

		await waitFor(() => expect(searches).toStrictEqual(['?from=start']));
	});

	it('WHEN the job runs again while the dialog is open and later fails again THEN the dialog stays closed', async () => {
		const user = userEvent.setup();
		const dead = job({ type: 'MOCK', status: 'DEAD_LETTERED' });
		const searches = answerRetry(dead);
		const { rerender } = renderWithProviders(
			<RetryJobButton job={dead} warning={WARNING} />,
		);

		await user.click(screen.getByRole('button', { name: 'Retry' }));
		expect(screen.getByRole('dialog')).toBeInTheDocument();

		rerender(<RetryJobButton job={requeued(dead)} warning={WARNING} />);
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		rerender(
			<RetryJobButton
				job={{ ...dead, updatedAt: '2026-12-01T09:00:09.000Z' }}
				warning={WARNING}
			/>,
		);

		expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(searches).toHaveLength(0);
	});

	it('WHEN no warning is given THEN Retry sends at once, with no dialog', async () => {
		const user = userEvent.setup();
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		const searches = answerRetry(dead);
		renderWithProviders(<RetryJobButton job={dead} />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		await waitFor(() => expect(searches).toStrictEqual(['']));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});
});

describe('RetryJobButton: refusals', () => {
	it('WHEN the API answers 409 JOB_NOT_DEAD_LETTERED THEN its copy is shown, the job is fetched once and the buttons go', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		answerRetry(dead, () =>
			fail(
				409,
				'JOB_NOT_DEAD_LETTERED',
				'Only dead-lettered jobs can be retried',
			),
		);
		const reads = countGets(dead, {
			...requeued(dead),
			status: 'RUNNING',
			attempts: 1,
			startedAt: LATER,
		} as Job);
		const { container } = renderWithProviders(<RetryJobButton job={dead} />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		await waitFor(() => expect(container).toBeEmptyDOMElement());
		expect(error).toHaveBeenCalledExactlyOnceWith(
			'Only failed jobs can be retried.',
		);
		expect(reads).toHaveLength(1);
	});

	it("WHEN a list row's retry answers 404 JOB_NOT_FOUND THEN its copy is shown and the job is read once, which finds nothing, so Retry stays", async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		answerRetry(dead, () => fail(404, 'JOB_NOT_FOUND', 'Job not found'));
		const reads: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(dead.id)}`, () => {
				reads.push(dead.id);
				return fail(404, 'JOB_NOT_FOUND', 'Job not found');
			}),
		);
		renderWithProviders(<RetryJobButton job={dead} />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		await waitFor(() => expect(reads).toHaveLength(1));
		expect(error).toHaveBeenCalledExactlyOnceWith(
			"This job doesn't exist, or isn't yours.",
		);
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Retry' })).toHaveAttribute(
				'aria-disabled',
				'false',
			),
		);
	});

	it('WHEN the type is at its cap THEN the server message is shown, nothing waits on a timer and nothing is refetched', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		const searches = answerRetry(dead, () =>
			fail(429, 'TOO_MANY_UNFINISHED_JOBS', CAP_MESSAGE),
		);
		const reads = countGets(dead, dead);
		renderWithProviders(<RetryJobButton job={dead} />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled(),
		);
		expect(error).toHaveBeenCalledExactlyOnceWith(CAP_MESSAGE);
		expect(screen.getByRole('button', { name: 'Start over' })).toBeEnabled();
		expect(searches).toHaveLength(1);
		expect(reads).toHaveLength(0);
	});

	it('WHEN the retry hits the rate limit THEN the wait copy is shown, and both buttons are aria-disabled for the wait: Retry keeps focus and sends nothing', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const dead = job({ type: 'import.csv', status: 'DEAD_LETTERED' });
		const searches = answerRetry(dead, () =>
			fail(429, 'TOO_MANY_REQUESTS', 'ThrottlerException: Too Many Requests', {
				headers: { 'Retry-After': '45' },
			}),
		);
		renderWithProviders(<RetryJobButton job={dead} />);
		await user.tab();

		await user.keyboard('{Enter}');

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				'Too many requests — try again in 45 s.',
			),
		);
		expect(screen.getByRole('button', { name: 'Retry' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		expect(screen.getByRole('button', { name: 'Start over' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		const retry = screen.getByRole('button', { name: 'Retry' });
		expect(retry).toHaveFocus();
		await user.keyboard('{Enter}');
		await user.click(screen.getByRole('button', { name: 'Start over' }));
		expect(searches).toHaveLength(1);
	});
});
