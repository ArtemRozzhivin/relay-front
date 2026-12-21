import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Job } from '@/entities/job';

import { api } from '@/shared/api';
import {
	apiUrl,
	fail,
	ok,
	page,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';
import { formatDateTime } from '@/shared/lib';
import { EmptyState } from '@/shared/ui';

import { waitForCountdown } from '@/__tests__/async';
import { fakeUuid, job, jobError } from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { renderWithProviders } from '@/__tests__/test-utils';

import { JobsTable, type JobsTableProps } from './jobs-table';

const EMPTY = 'No jobs yet';

const MINUTE = 60_000;

const minutesAgo = (minutes: number): string =>
	new Date(Date.now() - minutes * MINUTE).toISOString();

function answerJobs(
	pages: Record<string, { items: Job[]; next: string | null }>,
): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const answer = pages[url.searchParams.get('cursor') ?? 'first'];
			return ok(page(answer.items, answer.next));
		}),
	);
	return searches;
}

function renderTable(props: Partial<JobsTableProps> = {}) {
	return renderWithProviders(
		<JobsTable emptyState={<EmptyState title={EMPTY} />} {...props} />,
	);
}

async function rowOf(text: string): Promise<HTMLElement> {
	const cell = await screen.findByText(text);
	const row = cell.closest('tr');
	if (row === null) throw new Error(`"${text}" is not in a row`);
	return row;
}

function cellsOf(row: HTMLElement): string[] {
	return within(row)
		.getAllByRole('cell')
		.map((cell) => cell.textContent ?? '');
}

function clicksOn(link: HTMLElement) {
	const clicked = vi.fn();
	link.addEventListener('click', clicked);
	return clicked;
}

// After React's root listener, so the row sees the click as the browser would; jsdom can't navigate.
const stopNavigation = (event: Event): void => {
	event.preventDefault();
};

describe('JobsTable', () => {
	beforeEach(() => {
		document.addEventListener('click', stopNavigation);
	});

	afterEach(() => {
		document.removeEventListener('click', stopNavigation);
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('WHEN a page loads THEN each row shows type, status, progress, attempts "n of m" and the relative created time (JOBS-02, X-TIME-01)', async () => {
		answerJobs({
			first: {
				items: [
					job({ type: 'MOCK', status: 'RUNNING', createdAt: minutesAgo(3) }),
				],
				next: null,
			},
		});

		renderTable();

		const row = await rowOf('Mock job');
		expect(
			within(screen.getByRole('table', { name: 'Jobs' }))
				.getAllByRole('columnheader')
				.map((header) => header.textContent),
		).toStrictEqual([
			'Type',
			'Status',
			'Progress',
			'Attempts',
			'Created',
			'Pipeline',
		]);
		expect(cellsOf(row)).toStrictEqual([
			'Mock job, Running, created 3 minutes ago',
			'Running',
			'1 of 3',
			'1 of 5',
			'3 minutes ago',
			'',
		]);
		expect(within(row).getByRole('progressbar')).toHaveAttribute(
			'aria-valuetext',
			'1 of 3',
		);
	});

	it('WHEN a job has finished THEN its row keeps the progress figures with no bar', async () => {
		answerJobs({
			first: {
				items: [
					job({
						type: 'ai.enrich',
						status: 'SUCCEEDED',
						progress: { processed: 15, total: 15 },
						createdAt: minutesAgo(3),
					}),
				],
				next: null,
			},
		});

		renderTable();

		const row = await rowOf('AI enrichment');
		expect(within(row).getByText('15 of 15')).toBeInTheDocument();
		expect(within(row).queryByRole('progressbar')).not.toBeInTheDocument();
	});

	it('WHEN a job is retrying or being stopped THEN its badge reads Retrying with the failed attempt, or Stopping… (JOBS-02)', async () => {
		answerJobs({
			first: {
				items: [
					job({
						type: 'CHARGE',
						status: 'QUEUED',
						attempts: 1,
						error: jobError('ATTEMPT_FAILED', { attempt: 1 }),
					}),
					job({ type: 'MOCK', status: 'RUNNING', cancelRequested: true }),
				],
				next: null,
			},
		});

		renderTable();

		expect(cellsOf(await rowOf('Charge'))[1]).toBe(
			'RetryingAttempt 1 failed: Timed out',
		);
		expect(cellsOf(await rowOf('Mock job'))[1]).toBe('Stopping…');
	});

	it('WHEN the created time is hovered THEN the absolute time shows in a tooltip (X-TIME-01)', async () => {
		const user = userEvent.setup();
		const createdAt = minutesAgo(3);
		answerJobs({ first: { items: [job({ createdAt })], next: null } });
		renderTable();

		await user.hover(await screen.findByText('3 minutes ago'));

		expect(
			await screen.findByRole('tooltip', { name: formatDateTime(createdAt) }),
		).toBeInTheDocument();
		expect(screen.getByText('3 minutes ago')).toHaveAttribute(
			'datetime',
			createdAt,
		);
	});

	it('WHEN the list sits idle THEN the created time and the hidden text built from it move on each minute (X-TIME-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		answerJobs({
			first: {
				items: [
					job({
						type: 'import.csv',
						pipelineId: fakeUuid(),
						createdAt: minutesAgo(3),
					}),
				],
				next: null,
			},
		});
		renderTable();
		const row = await rowOf('3 minutes ago');

		act(() => vi.advanceTimersByTime(10 * MINUTE));

		expect(within(row).getByText('13 minutes ago')).toBeInTheDocument();
		expect(
			within(row).getByRole('link', {
				name: /^Import ?, Waiting, created 13 minutes ago$/,
			}),
		).toBeInTheDocument();
		expect(
			within(row).getByRole('link', {
				name: 'View pipeline for the Import job created 13 minutes ago',
			}),
		).toBeInTheDocument();
	});

	it('WHEN a page loads THEN each row links to its job details, named for screen readers by its type, status and when it was created (JOBS-03)', async () => {
		const [first, second] = [
			job({ type: 'MOCK', status: 'RUNNING', createdAt: minutesAgo(3) }),
			job({ type: 'CHARGE', status: 'SUCCEEDED', createdAt: minutesAgo(5) }),
		];
		answerJobs({ first: { items: [first, second], next: null } });

		renderTable();

		// jsdom puts a space between the visible type and the hidden text that follows it.
		expect(
			await screen.findByRole('link', {
				name: /^Mock job ?, Running, created 3 minutes ago$/,
			}),
		).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(first.id));
		expect(
			screen.getByRole('link', {
				name: /^Charge ?, Done, created 5 minutes ago$/,
			}),
		).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(second.id));
	});

	it('WHEN a cell outside the links is clicked THEN the row follows its job link', async () => {
		const user = userEvent.setup();
		answerJobs({ first: { items: [job({ status: 'RUNNING' })], next: null } });
		renderTable();
		const row = await rowOf('Mock job');
		const followed = clicksOn(
			within(row).getByRole('link', { name: /^Mock job ?,/ }),
		);

		await user.click(within(row).getByText('1 of 5'));

		expect(followed).toHaveBeenCalledTimes(1);
	});

	it.each([
		['Ctrl', { ctrlKey: true }],
		['Cmd', { metaKey: true }],
		['Shift', { shiftKey: true }],
	])(
		'WHEN a cell outside the links is %s-clicked THEN the job opens in a new tab and this tab keeps the list',
		async (_, modifier) => {
			const opened = vi.spyOn(window, 'open').mockReturnValue(null);
			const shown = job({ status: 'RUNNING' });
			answerJobs({ first: { items: [shown], next: null } });
			renderTable();
			const row = await rowOf('Mock job');
			const followed = clicksOn(
				within(row).getByRole('link', { name: /^Mock job/ }),
			);

			fireEvent.click(within(row).getByText('1 of 5'), modifier);

			expect(opened).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.JOB_DETAILS(shown.id),
				'_blank',
				'noopener',
			);
			expect(followed).not.toHaveBeenCalled();
		},
	);

	it('WHEN a cell outside the links is middle-clicked THEN the job opens in a new tab, and a right click opens nothing', async () => {
		const opened = vi.spyOn(window, 'open').mockReturnValue(null);
		const shown = job({ status: 'RUNNING' });
		answerJobs({ first: { items: [shown], next: null } });
		renderTable();
		const cell = within(await rowOf('Mock job')).getByText('1 of 5');

		fireEvent(cell, new MouseEvent('auxclick', { bubbles: true, button: 2 }));
		expect(opened).not.toHaveBeenCalled();

		fireEvent(cell, new MouseEvent('auxclick', { bubbles: true, button: 1 }));
		expect(opened).toHaveBeenCalledExactlyOnceWith(
			ROUTING_PATH.JOB_DETAILS(shown.id),
			'_blank',
			'noopener',
		);
	});

	it('WHEN the click ends a text selection in the row THEN the job is not opened', async () => {
		answerJobs({ first: { items: [job({ status: 'RUNNING' })], next: null } });
		renderTable();
		const row = await rowOf('Mock job');
		const followed = clicksOn(
			within(row).getByRole('link', { name: /^Mock job ?,/ }),
		);
		const selection = vi
			.spyOn(window, 'getSelection')
			.mockReturnValue({ isCollapsed: false } as Selection);

		fireEvent.click(within(row).getByText('1 of 5'));

		selection.mockRestore();
		expect(followed).not.toHaveBeenCalled();
	});

	it('WHEN a job has a pipelineId THEN its Pipeline cell links to the pipeline, and clicking it does not open the job (JOBS-02)', async () => {
		const user = userEvent.setup();
		const pipelineId = fakeUuid();
		answerJobs({
			first: {
				items: [
					job({ type: 'import.csv', pipelineId }),
					job({ type: 'MOCK', pipelineId: null }),
				],
				next: null,
			},
		});
		renderTable();

		const pipelineRow = await rowOf('Import');
		const pipelineLink = within(pipelineRow).getByRole('link', {
			name: /^View pipeline for the Import job created /,
		});
		expect(pipelineLink).toHaveAttribute(
			'href',
			ROUTING_PATH.PIPELINE_DETAILS(pipelineId),
		);
		expect(
			within(await rowOf('Mock job')).queryByRole('link', {
				name: /^View pipeline/,
			}),
		).toBeNull();

		const jobFollowed = clicksOn(
			within(pipelineRow).getByRole('link', { name: /^Import ?,/ }),
		);
		const pipelineFollowed = clicksOn(pipelineLink);
		await user.click(pipelineLink);

		expect(pipelineFollowed).toHaveBeenCalledTimes(1);
		expect(jobFollowed).not.toHaveBeenCalled();
	});

	it('WHEN Load more is clicked THEN the next page is asked with the cursor and its rows append in order (X-LIST-01)', async () => {
		const user = userEvent.setup();
		const [mock, charge, imported] = [
			job({ type: 'MOCK' }),
			job({ type: 'CHARGE' }),
			job({ type: 'import.csv' }),
		];
		const searches = answerJobs({
			first: { items: [mock, charge], next: 'c1' },
			c1: { items: [imported], next: null },
		});
		renderTable();
		await screen.findByText('Mock job');

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await screen.findByText('Import');
		expect(
			screen
				.getAllByRole('link', { name: /^(Mock job|Charge|Import) ?,/ })
				.map((link) => link.getAttribute('href')),
		).toStrictEqual(
			[mock, charge, imported].map(({ id }) => ROUTING_PATH.JOB_DETAILS(id)),
		);
		expect(searches).toStrictEqual(['', '?cursor=c1']);
		expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
	});

	it('WHEN Load more is pressed while a live update asks the list again THEN the button is busy and the next page is asked once that answer is in (X-LIST-01)', async () => {
		const user = userEvent.setup();
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		let firstPages = 0;
		const searches: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async ({ request }) => {
				const url = new URL(request.url);
				searches.push(url.search);
				if (url.searchParams.has('cursor')) {
					return ok(page([job({ type: 'CHARGE' })]));
				}
				if (++firstPages > 1) await held;
				return ok(page([job({ type: 'MOCK' })], 'c1'));
			}),
		);
		const { store } = renderTable();
		await screen.findByText('Mock job');

		act(() => {
			store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));
		});
		await waitFor(() => expect(searches).toHaveLength(2));
		const loadMore = screen.getByRole('button', { name: 'Load more' });
		await waitFor(() => expect(loadMore).toHaveAttribute('aria-busy', 'true'));
		await user.click(loadMore);
		expect(searches).toStrictEqual(['', '']);

		release();

		expect(await screen.findByText('Charge')).toBeInTheDocument();
		expect(searches).toStrictEqual(['', '', '?cursor=c1']);
	});

	it('WHEN rows show THEN no total is written (JOBS-01)', async () => {
		answerJobs({ first: { items: [job(), job()], next: 'c1' } });

		const { container } = renderTable();

		await screen.findAllByText('Mock job');
		expect(container).not.toHaveTextContent(/\bof \d+ jobs\b|showing|total/i);
	});

	it('WHEN filters and a limit are given THEN exactly those are sent', async () => {
		const searches = answerJobs({ first: { items: [job()], next: null } });

		renderTable({ filters: { status: 'DEAD_LETTERED' }, limit: 20 });

		await screen.findByText('Mock job');
		expect(searches).toStrictEqual(['?status=DEAD_LETTERED&limit=20']);
	});

	it('WHEN showLoadMore is false THEN no Load more shows, even with a next page', async () => {
		answerJobs({ first: { items: [job()], next: 'c1' } });

		renderTable({ showLoadMore: false });

		await screen.findByText('Mock job');
		expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
	});

	it.each([
		[true, '2 jobs shown, more to load.'],
		[false, '2 jobs shown.'],
	])(
		'WHEN a filter change brings a list with a next page and showLoadMore is %s THEN screen readers hear "%s"',
		async (showLoadMore, announced) => {
			answerJobs({ first: { items: [job(), job()], next: 'c1' } });
			const regions = watchLiveRegions();
			const { rerender } = renderTable({ showLoadMore });
			await screen.findAllByText('Mock job');

			rerender(
				<JobsTable
					emptyState={<EmptyState title={EMPTY} />}
					showLoadMore={showLoadMore}
					filters={{ type: 'MOCK' }}
				/>,
			);

			regions.expectReadOut(await screen.findByText(announced), announced);
		},
	);

	it('WHEN the list is empty THEN the emptyState shows instead of the table (X-STATE-01)', async () => {
		answerJobs({ first: { items: [], next: null } });

		renderTable();

		expect(await screen.findByText(EMPTY)).toBeInTheDocument();
		expect(screen.queryByRole('table')).toBeNull();
		expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
	});

	it('WHEN the first page is loading THEN skeleton rows show and "Loading jobs…" is announced (X-STATE-01)', async () => {
		let release!: () => void;
		const held = new Promise<void>((done) => {
			release = done;
		});
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async () => {
				await held;
				return ok(page([job()]));
			}),
		);

		const { container } = renderTable();

		expect(screen.getByText('Loading jobs…')).toHaveAttribute('role', 'status');
		expect(
			container.querySelectorAll('[data-slot="skeleton"]').length,
		).toBeGreaterThan(0);
		expect(screen.queryByText(EMPTY)).toBeNull();

		release();
		expect(await screen.findByText('Mock job')).toBeInTheDocument();
		expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it('WHEN the list answers 500 THEN the error shows with "Reference: {requestId}" and Retry loads it again (X-STATE-01)', async () => {
		const user = userEvent.setup();
		let calls = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => {
				calls += 1;
				return calls === 1
					? fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: ok(page([job()]));
			}),
		);
		renderTable();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Something went wrong. Please try again.');
		expect(alert).toHaveTextContent(`Reference: ${TEST_REQUEST_ID}`);
		expect(screen.queryByText(EMPTY)).toBeNull();

		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		expect(await screen.findByText('Mock job')).toBeInTheDocument();
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it("WHEN Relay can't be reached THEN the network copy shows without a reference (X-STATE-01)", async () => {
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => HttpResponse.error()),
		);

		renderTable();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(
			"Can't reach Relay. Check your connection.",
		);
		expect(alert).not.toHaveTextContent('Reference:');
	});

	it('WHEN Load more fails THEN the loaded rows stay, the error shows, and Load more tries the page again; once it brings the last page, focus moves to the new last row', async () => {
		const user = userEvent.setup();
		let nextPageCalls = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				if (!new URL(request.url).searchParams.has('cursor')) {
					return ok(page([job({ type: 'MOCK' })], 'c1'));
				}
				nextPageCalls += 1;
				return nextPageCalls === 1
					? fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: ok(page([job({ type: 'CHARGE' })]));
			}),
		);
		renderTable();
		await screen.findByText('Mock job');

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		expect(await screen.findByRole('alert')).toHaveTextContent(
			`Reference: ${TEST_REQUEST_ID}`,
		);
		expect(screen.getByText('Mock job')).toBeInTheDocument();

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		expect(await screen.findByText('Charge')).toBeInTheDocument();
		await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
		expect(screen.getByText('Mock job')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
		const lastRow = await rowOf('Charge');
		await waitFor(() =>
			expect(lastRow).toContainElement(document.activeElement as HTMLElement),
		);
	});

	it('WHEN Retry in the error under the rows replaces it THEN focus moves once, to the list that held it, and stays there', async () => {
		const user = userEvent.setup();
		let nextPageCalls = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				if (!new URL(request.url).searchParams.has('cursor')) {
					return ok(page([job({ type: 'MOCK' })], 'c1'));
				}
				nextPageCalls += 1;
				return nextPageCalls === 1
					? fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: ok(page([job({ type: 'CHARGE' })], 'c2'));
			}),
		);
		renderTable();
		await screen.findByText('Mock job');
		await user.click(screen.getByRole('button', { name: 'Load more' }));
		const alert = await screen.findByRole('alert');
		const list = screen
			.getByRole('table', { name: 'Jobs' })
			.closest('[data-slot="table-container"]')?.parentElement as HTMLElement;

		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
		await waitFor(() => expect(list).toHaveFocus());
		await act(() => Promise.resolve());
		expect(list).toHaveFocus();
		expect(
			screen.getByRole('button', { name: 'Load more' }),
		).toBeInTheDocument();
	});

	it('WHEN the list answers 429 with Retry-After THEN the wait counts down, Retry does nothing until it ends, then Retry loads the list (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		let calls = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => {
				calls += 1;
				return calls === 1
					? fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
							headers: { 'Retry-After': '30' },
						})
					: ok(page([job()]));
			}),
		);
		renderTable();

		const alert = await screen.findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(20_000));
		expect(alert).toHaveTextContent('Too many requests — try again in 10 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');

		act(() => vi.advanceTimersByTime(10_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(calls).toBe(1);

		fireEvent.click(retry);

		expect(await screen.findByText('Mock job')).toBeInTheDocument();
		expect(calls).toBe(2);
	});

	it('WHEN Load more answers 429 with Retry-After THEN the rows stay, the wait counts down under them, and neither Retry nor Load more sends anything until it ends (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		let nextPageAsks = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				if (!new URL(request.url).searchParams.has('cursor')) {
					return ok(page([job()], 'c1'));
				}
				nextPageAsks += 1;
				return nextPageAsks === 1
					? fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
							headers: { 'Retry-After': '45' },
						})
					: ok(page([job({ type: 'CHARGE' })]));
			}),
		);
		renderTable();
		await screen.findByText('Mock job');
		const loadMore = screen.getByRole('button', { name: 'Load more' });

		fireEvent.click(loadMore);

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Too many requests — try again in 45 s.');
		expect(
			within(alert).getByRole('button', { name: 'Retry' }),
		).toHaveAttribute('aria-disabled', 'true');
		expect(loadMore).toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByText('Mock job')).toBeInTheDocument();
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(1_000));
		expect(alert).toHaveTextContent('Too many requests — try again in 44 s.');
		fireEvent.click(loadMore);
		await act(() => Promise.resolve());
		expect(nextPageAsks).toBe(1);

		act(() => vi.advanceTimersByTime(44_000));
		expect(loadMore).toHaveAttribute('aria-disabled', 'false');
		fireEvent.click(loadMore);

		expect(await screen.findByText('Charge')).toBeInTheDocument();
		expect(nextPageAsks).toBe(2);
	});
});
