import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Job } from '@/entities/job';

import { getRelayError } from '@/shared/api';
import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';
import { EmptyState, toast } from '@/shared/ui';

import { job, jobError } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { DeadLettersTable } from './dead-letters-table';
import { DeadLettersTableSkeleton } from './dead-letters-table-skeleton';

const FIVE_MINUTES_AFTER_FAILURE = '2026-12-01T09:05:04.750Z';

const PIPELINE_ID = '3f1e2d4c-5b6a-4798-8a9b-0c1d2e3f4a5b';

const NOTHING_FAILED = <EmptyState title="Nothing failed" />;

function deadImport(overrides: Partial<Job> = {}) {
	return job({
		type: 'import.csv',
		status: 'DEAD_LETTERED',
		maxAttempts: 3,
		error: jobError('TERMINAL_FAILURE', {
			message: 'The file has no sku, price column — the header must name …',
		}),
		...overrides,
	});
}

function deadBatch(overrides: Partial<Job> = {}) {
	return job({
		type: 'ai.enrich',
		status: 'DEAD_LETTERED',
		pipelineId: PIPELINE_ID,
		error: jobError('ATTEMPTS_EXHAUSTED', {
			attempt: 5,
			message: 'A service the job calls is busy; retry after 60000 ms',
		}),
		...overrides,
	});
}

function requeued(dead: Job): Job {
	return {
		...dead,
		status: 'QUEUED',
		attempts: 0,
		error: null,
		startedAt: null,
		finishedAt: null,
		updatedAt: FIVE_MINUTES_AFTER_FAILURE,
	} as Job;
}

function answerRetries(...dead: Job[]) {
	const sent: string[] = [];
	for (const subject of dead) {
		server.use(
			http.post(
				`${apiUrl}${API_ROUTES.JOBS.RETRY(subject.id)}`,
				({ request }) => {
					sent.push(`${subject.id}${new URL(request.url).search}`);
					return ok(requeued(subject), { status: 202 });
				},
			),
		);
	}
	return sent;
}

function rowOf(subject: Job): HTMLElement {
	// jsdom puts a space between the visible type and the hidden text that follows it.
	const link = screen.getByRole('link', {
		name: subject.type === 'import.csv' ? /^Import ?,/ : /^AI enrichment ?,/,
	});
	const row = link.closest('tr');
	if (row === null) throw new Error('The type link sits outside a row');
	return row;
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(FIVE_MINUTES_AFTER_FAILURE));
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('DeadLettersTable: rows', () => {
	it('WHEN dead letters render THEN each row shows its type linked to its details, the reason in plain words with the message, attempts, when it failed, and a pipeline link named after its row only when it has one (FAIL-13, PIPE-09)', () => {
		const imported = deadImport();
		const batch = deadBatch();

		renderWithProviders(
			<DeadLettersTable
				items={[imported, batch]}
				emptyState={NOTHING_FAILED}
			/>,
		);

		const table = screen.getByRole('table', { name: 'Failed jobs' });
		expect(
			within(table)
				.getAllByRole('columnheader')
				.map((header) => header.textContent),
		).toStrictEqual([
			'Type',
			'Reason',
			'Attempts',
			'Failed',
			'Pipeline',
			'Actions',
		]);

		const importRow = rowOf(imported);
		expect(
			within(importRow).getByRole('link', {
				name: /^Import ?, failed 5 minutes ago$/,
			}),
		).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(imported.id));
		expect(importRow).toHaveTextContent("Can't be fixed by retrying");
		expect(importRow).toHaveTextContent(
			'The file has no sku, price column — the header must name …',
		);
		expect(importRow).toHaveTextContent('3 of 3');
		expect(within(importRow).getByText('5 minutes ago')).toHaveAttribute(
			'dateTime',
			imported.finishedAt,
		);
		expect(
			within(importRow).queryByRole('link', { name: /^View pipeline/ }),
		).not.toBeInTheDocument();

		const batchRow = rowOf(batch);
		expect(batchRow).toHaveTextContent('Gave up after retries');
		expect(batchRow).toHaveTextContent(
			'A service the job calls is busy; retry after 60000 ms',
		);
		expect(batchRow).toHaveTextContent('5 of 5');
		expect(
			within(batchRow).getByRole('link', {
				name: 'View pipeline for the AI enrichment job that failed 5 minutes ago',
			}),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(PIPELINE_ID));
	});

	it("WHEN rows render THEN each Retry and Start over carries its row's job and failure time for screen readers", () => {
		const imported = deadImport();
		const batch = deadBatch();

		renderWithProviders(
			<DeadLettersTable
				items={[imported, batch]}
				emptyState={NOTHING_FAILED}
			/>,
		);

		expect(
			within(rowOf(imported)).getByRole('button', {
				name: 'Retry the Import job that failed 5 minutes ago',
			}),
		).toHaveTextContent(/^Retry/);
		expect(
			within(rowOf(imported)).getByRole('button', {
				name: 'Start over the Import job that failed 5 minutes ago',
			}),
		).toBeInTheDocument();
		expect(
			within(rowOf(batch)).getByRole('button', {
				name: 'Retry the AI enrichment job that failed 5 minutes ago',
			}),
		).toBeInTheDocument();
	});

	it('WHEN a mock job failed THEN its Retry names it as a job once', () => {
		const mock = deadBatch({ type: 'MOCK', pipelineId: null });

		renderWithProviders(
			<DeadLettersTable items={[mock]} emptyState={NOTHING_FAILED} />,
		);

		expect(
			screen.getByRole('button', {
				name: 'Retry the Mock job that failed 5 minutes ago',
			}),
		).toBeInTheDocument();
	});

	it('WHEN an import failed as mostly invalid rows THEN the row says it is probably the wrong file', () => {
		const wrongFile = deadImport({
			error: jobError('TERMINAL_FAILURE', {
				reason: 'IMPORT_MOSTLY_INVALID',
				message: '57 of the first 100 rows are invalid (line 3: price: …); …',
			}),
		});

		renderWithProviders(
			<DeadLettersTable items={[wrongFile]} emptyState={NOTHING_FAILED} />,
		);

		expect(rowOf(wrongFile)).toHaveTextContent(
			'Most of the first rows are invalid: this is probably the wrong file.',
		);
	});

	it('WHEN the failure code is one this build does not know THEN the row shows the reference copy instead of the message', () => {
		const unknown = deadBatch({
			error: {
				code: 'SOMETHING_NEW' as never,
				message: 'internal detail',
			},
		});

		renderWithProviders(
			<DeadLettersTable items={[unknown]} emptyState={NOTHING_FAILED} />,
		);

		const row = rowOf(unknown);
		expect(row).toHaveTextContent(
			`Something went wrong. Reference: ${unknown.correlationId}`,
		);
		expect(row).not.toHaveTextContent('internal detail');
	});

	it('WHEN there are no items THEN the empty state shows and no table (FAIL-14)', () => {
		renderWithProviders(
			<DeadLettersTable items={[]} emptyState={NOTHING_FAILED} />,
		);

		expect(screen.getByText('Nothing failed')).toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
	});

	it('WHEN showPipelineLink is false THEN no row links to its pipeline and the Pipeline column is gone', () => {
		const batch = deadBatch();

		renderWithProviders(
			<DeadLettersTable
				items={[batch]}
				emptyState={NOTHING_FAILED}
				showPipelineLink={false}
			/>,
		);

		expect(
			screen.getAllByRole('columnheader').map((header) => header.textContent),
		).toStrictEqual(['Type', 'Reason', 'Attempts', 'Failed', 'Actions']);
		expect(within(rowOf(batch)).getAllByRole('cell')).toHaveLength(5);
		expect(
			screen.queryByRole('link', { name: /^View pipeline/ }),
		).not.toBeInTheDocument();
	});

	it('WHEN a label is given THEN the table is announced by it', () => {
		renderWithProviders(
			<DeadLettersTable
				items={[deadBatch()]}
				emptyState={NOTHING_FAILED}
				label="Failed batches"
			/>,
		);

		expect(
			screen.getByRole('table', { name: 'Failed batches' }),
		).toBeInTheDocument();
	});
});

describe('DeadLettersTable: Load more', () => {
	it('WHEN the list was rate limited THEN Load more ignores presses until the wait ends', () => {
		const onLoadMore = vi.fn();
		const rateLimited = getRelayError({
			status: 429,
			data: {
				success: false,
				error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests' },
				requestId: '3f2b8c1e-9d4a-4e7b-8f60-2a1c5d9e7b34',
			},
			retryAfterSeconds: 30,
			receivedAt: Date.now(),
		});
		renderWithProviders(
			<DeadLettersTable
				items={[deadBatch()]}
				emptyState={NOTHING_FAILED}
				hasMore
				onLoadMore={onLoadMore}
				error={rateLimited}
			/>,
		);
		const loadMore = screen.getByRole('button', { name: 'Load more' });

		fireEvent.click(loadMore);

		expect(loadMore).toHaveAttribute('aria-disabled', 'true');
		expect(onLoadMore).not.toHaveBeenCalled();
	});
});

describe('DeadLettersTable: retrying a row', () => {
	it('WHEN Retry is clicked on a row THEN that job alone is retried where it stopped, its buttons go and focus stays in its row (FAIL-05)', async () => {
		vi.useRealTimers();
		const user = userEvent.setup();
		const success = vi.spyOn(toast, 'success');
		const first = deadBatch();
		const second = deadBatch();
		const sent = answerRetries(first, second);
		renderWithProviders(
			<DeadLettersTable items={[first, second]} emptyState={NOTHING_FAILED} />,
		);
		const [firstRow, secondRow] = screen
			.getAllByRole('link', { name: /^AI enrichment ?,/ })
			.map((link) => link.closest('tr') as HTMLElement);

		await user.click(
			within(firstRow).getByRole('button', { name: /^Retry the / }),
		);

		await waitFor(() =>
			expect(
				within(firstRow).queryByRole('button', { name: /^Retry the / }),
			).not.toBeInTheDocument(),
		);
		expect(sent).toStrictEqual([first.id]);
		await waitFor(() =>
			expect(
				within(firstRow).getByRole('link', { name: /^View pipeline for / }),
			).toHaveFocus(),
		);
		expect(success).toHaveBeenCalledWith(
			'Queued to run again.',
			expect.anything(),
		);
		expect(
			within(secondRow).getByRole('button', { name: /^Retry the / }),
		).toBeEnabled();
	});

	it('WHEN Start over is clicked on an import row THEN it is retried from the first row, and other types offer no Start over (FAIL-06)', async () => {
		vi.useRealTimers();
		const user = userEvent.setup();
		const success = vi.spyOn(toast, 'success');
		const imported = deadImport();
		const batch = deadBatch();
		const sent = answerRetries(imported);
		renderWithProviders(
			<DeadLettersTable
				items={[imported, batch]}
				emptyState={NOTHING_FAILED}
			/>,
		);

		expect(
			within(rowOf(batch)).queryByRole('button', { name: /^Start over the / }),
		).not.toBeInTheDocument();

		await user.click(
			within(rowOf(imported)).getByRole('button', { name: /^Start over the / }),
		);

		await waitFor(() =>
			expect(success).toHaveBeenCalledWith(
				'Queued to start over from the first row.',
				undefined,
			),
		);
		expect(sent).toStrictEqual([`${imported.id}?from=start`]);
	});

	it('WHEN retryWarning returns a warning for a row THEN its Retry asks first and sends nothing until confirmed, while a row without one retries at once', async () => {
		vi.useRealTimers();
		const user = userEvent.setup();
		const warned = deadImport({ pipelineId: PIPELINE_ID });
		const plain = deadBatch();
		const sent = answerRetries(warned, plain);
		const retryWarning = vi.fn((subject: Job) =>
			subject.id === warned.id ? 'Think twice.' : undefined,
		);
		renderWithProviders(
			<DeadLettersTable
				items={[warned, plain]}
				emptyState={NOTHING_FAILED}
				retryWarning={retryWarning}
			/>,
		);

		await user.click(
			within(rowOf(warned)).getByRole('button', { name: /^Retry the / }),
		);

		const dialog = await screen.findByRole('dialog', {
			name: 'Retry this job?',
		});
		expect(dialog).toHaveTextContent('Think twice.');
		expect(sent).toHaveLength(0);

		await user.click(
			within(dialog).getByRole('button', { name: 'Retry anyway' }),
		);
		await waitFor(() => expect(sent).toStrictEqual([warned.id]));

		await user.click(
			within(rowOf(plain)).getByRole('button', { name: /^Retry the / }),
		);
		await waitFor(() => expect(sent).toHaveLength(2));
		expect(sent[1]).toBe(plain.id);
		expect(retryWarning).toHaveBeenCalledWith(warned);
		expect(retryWarning).toHaveBeenCalledWith(plain);
	});
});

describe('DeadLettersTable: more rows', () => {
	it('WHEN more rows remain and Load more is pressed THEN onLoadMore is called', async () => {
		vi.useRealTimers();
		const user = userEvent.setup();
		const onLoadMore = vi.fn();
		renderWithProviders(
			<DeadLettersTable
				items={[deadBatch()]}
				emptyState={NOTHING_FAILED}
				hasMore
				onLoadMore={onLoadMore}
			/>,
		);

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		expect(onLoadMore).toHaveBeenCalledOnce();
	});

	it('WHEN no more rows remain, or no onLoadMore is given THEN there is no Load more', () => {
		const { rerender } = renderWithProviders(
			<DeadLettersTable
				items={[deadBatch()]}
				emptyState={NOTHING_FAILED}
				hasMore={false}
				onLoadMore={vi.fn()}
			/>,
		);
		expect(
			screen.queryByRole('button', { name: 'Load more' }),
		).not.toBeInTheDocument();

		rerender(
			<DeadLettersTable
				items={[deadBatch()]}
				emptyState={NOTHING_FAILED}
				hasMore
			/>,
		);
		expect(
			screen.queryByRole('button', { name: 'Load more' }),
		).not.toBeInTheDocument();
	});

	it('WHEN the skeleton renders THEN screen readers hear that failed jobs are loading', () => {
		renderWithProviders(<DeadLettersTableSkeleton />);

		expect(screen.getByRole('status')).toHaveTextContent(
			'Loading failed jobs…',
		);
	});

	it('WHEN the skeleton is told to hide the pipeline link THEN it has no Pipeline column either', () => {
		renderWithProviders(<DeadLettersTableSkeleton showPipelineLink={false} />);

		expect(
			screen
				.getAllByRole('columnheader', { hidden: true })
				.map((header) => header.textContent),
		).toStrictEqual(['Type', 'Reason', 'Attempts', 'Failed', 'Actions']);
		expect(
			screen.getAllByRole('row', { hidden: true })[1]?.children,
		).toHaveLength(5);
	});
});
