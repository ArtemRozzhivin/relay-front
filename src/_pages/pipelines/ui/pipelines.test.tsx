import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';

import type { Pipeline } from '@/entities/pipeline';

import { api, LIST_TAG_ID } from '@/shared/api';
import {
	apiUrl,
	fail,
	ok,
	page,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { deferred, waitForCountdown } from '@/__tests__/async';
import { pipeline } from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { renderWithProviders } from '@/__tests__/test-utils';

import { PipelinesPage } from './pipelines';

const MINUTE = 60_000;

const minutesAgo = (minutes: number): string =>
	new Date(Date.now() - minutes * MINUTE).toISOString();

type Answer = { items: Pipeline[]; next?: string | null };

function answerPipelines(
	answer: (params: URLSearchParams) => Answer = () => ({
		items: [pipeline()],
	}),
): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const { items, next = null } = answer(url.searchParams);
			return ok(page(items, next));
		}),
	);
	return searches;
}

function renderPage(searchParams = '') {
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const user = userEvent.setup();
	const view = renderWithProviders(<PipelinesPage />, {
		searchParams,
		onUrlUpdate,
	});
	return { ...view, user, onUrlUpdate };
}

function lastUrl(onUrlUpdate: Mock<OnUrlUpdateFunction>) {
	return onUrlUpdate.mock.lastCall?.[0].searchParams.toString();
}

const statusFilter = () => screen.getByRole('combobox', { name: 'Status' });

const table = () => screen.getByRole('table', { name: 'Pipelines' });

const rows = () => within(table()).getAllByRole('row').slice(1);

const viewLinks = () =>
	within(table()).getAllByRole('link', { name: /^View pipeline for / });

function cellsOf(row: HTMLElement): string[] {
	return within(row)
		.getAllByRole('cell')
		.map((cell) => cell.textContent ?? '');
}

async function pick(user: UserEvent, option: string): Promise<void> {
	await user.click(statusFilter());
	await user.click(await screen.findByRole('option', { name: option }));
}

describe('PipelinesPage', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN the page opens THEN it is titled, says what it lists, offers New import, and asks for the pipelines with no filter', async () => {
		const searches = answerPipelines();

		renderPage();

		expect(
			screen.getByRole('heading', { level: 1, name: 'Pipelines' }),
		).toBeVisible();
		expect(
			screen.getByText(
				'Every Import and enrich run, newest first, with how far each one got.',
			),
		).toBeVisible();
		expect(screen.getByRole('link', { name: 'New import' })).toHaveAttribute(
			'href',
			ROUTING_PATH.IMPORTS.NEW,
		);
		await screen.findByRole('table', { name: 'Pipelines' });
		expect(searches).toStrictEqual(['']);
		expect(statusFilter()).toHaveTextContent('Any status');
	});

	it('WHEN pipelines load THEN each row shows when it was created, its status, its stages on a mini track named with each one’s state, the products it imported, and a link named after it', async () => {
		const createdAt = minutesAgo(3);
		const completed = pipeline({ status: 'COMPLETED', createdAt });
		const running = pipeline({
			status: 'RUNNING',
			createdAt,
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 2, RUNNING: 1, QUEUED: 3 },
				'image.process': { SUCCEEDED: 3 },
			},
		});
		const failed = pipeline({ status: 'FAILED', createdAt });
		answerPipelines(() => ({ items: [running, completed, failed] }));

		renderPage();

		await screen.findByRole('table', { name: 'Pipelines' });
		expect(
			within(table())
				.getAllByRole('columnheader')
				.map((header) => header.textContent),
		).toStrictEqual([
			'Created',
			'Status',
			'Stages',
			'Imported',
			'Invalid rows',
			'Details',
		]);
		const link = 'View pipeline for the pipeline started 3 minutes ago';
		expect(rows().map(cellsOf)).toStrictEqual([
			['3 minutes ago', 'Running', '', '', '', link],
			['3 minutes ago', 'Completed', '', '118', '2', link],
			['3 minutes ago', 'Failed', '', '', '', link],
		]);
		expect(viewLinks().map((each) => each.getAttribute('href'))).toStrictEqual(
			[running, completed, failed].map(({ id }) =>
				ROUTING_PATH.PIPELINE_DETAILS(id),
			),
		);
		expect(
			rows().map((row) =>
				within(row).getByRole('img').getAttribute('aria-label'),
			),
		).toStrictEqual([
			'Import: Done. AI enrichment: Running, 2 of 6 batches done. Images: Done, 3 of 3 batches done. Summary: Waiting.',
			'Import: Done. AI enrichment: Done, 6 of 6 batches done. Images: Done, 3 of 3 batches done. Summary: Done, recorded the pipeline as completed.',
			'Import: Failed. AI enrichment: Not started. Images: Not started. Summary: Done, recorded the pipeline as failed.',
		]);
	});

	it('WHEN a row’s mini track is focused THEN a tooltip lists its stages', async () => {
		answerPipelines(() => ({
			items: [pipeline({ status: 'COMPLETED', createdAt: minutesAgo(3) })],
		}));
		const { user } = renderPage();
		await screen.findByRole('table', { name: 'Pipelines' });
		const time = within(rows()[0]).getByText('3 minutes ago');
		act(() => time.parentElement?.focus());

		await user.tab();

		expect(within(rows()[0]).getByRole('img')).toHaveFocus();
		expect(await screen.findByRole('tooltip')).toHaveTextContent(
			'Import DoneAI enrichment Done, 6 of 6 batches doneImages Done, 3 of 3 batches doneSummary Done, recorded the pipeline as completed',
		);
	});

	it('WHEN a running pipeline’s summary step failed THEN its status says so under the badge', async () => {
		const stuck = pipeline({
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'image.process': { SUCCEEDED: 3 },
				'pipeline.finalize': { DEAD_LETTERED: 1 },
			},
		});
		answerPipelines(() => ({ items: [stuck] }));

		renderPage();

		await screen.findByRole('table', { name: 'Pipelines' });
		expect(cellsOf(rows()[0])[1]).toBe('RunningSummary step failed');
	});

	it('WHEN the created time is hovered THEN the exact date and time show', async () => {
		const user = userEvent.setup();
		answerPipelines(() => ({
			items: [pipeline({ createdAt: minutesAgo(3) })],
		}));
		renderPage();

		await user.hover(await screen.findByText('3 minutes ago'));

		expect(await screen.findByRole('tooltip')).toBeInTheDocument();
	});

	it('WHEN the first page is loading THEN placeholder rows show and "Loading pipelines…" is announced', async () => {
		const held = deferred<void>();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, async () => {
				await held.promise;
				return ok(page([pipeline()]));
			}),
		);

		const { container } = renderPage();

		expect(await screen.findByText('Loading pipelines…')).toHaveAttribute(
			'role',
			'status',
		);
		expect(
			container.querySelectorAll('[data-slot="skeleton"]').length,
		).toBeGreaterThan(0);
		expect(screen.queryByText('No pipelines yet')).toBeNull();

		held.resolve();

		await screen.findByRole('table', { name: 'Pipelines' });
		expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it('WHEN the list answers 500 THEN the error shows with its reference, and Retry loads it', async () => {
		let asked = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, () => {
				asked += 1;
				return asked === 1
					? fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: ok(page([pipeline()]));
			}),
		);
		const { user } = renderPage();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Something went wrong. Please try again.');
		expect(alert).toHaveTextContent(`Reference: ${TEST_REQUEST_ID}`);
		expect(screen.queryByText('No pipelines yet')).toBeNull();

		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		await screen.findByRole('table', { name: 'Pipelines' });
		expect(screen.queryByRole('alert')).toBeNull();
		expect(asked).toBe(2);
	});

	it('WHEN the list answers 429 with Retry-After THEN the wait counts down, Retry sends nothing until it ends, then Retry loads the list', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		let asked = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, () => {
				asked += 1;
				return asked === 1
					? fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
							headers: { 'Retry-After': '30' },
						})
					: ok(page([pipeline()]));
			}),
		);
		renderPage();

		const alert = await screen.findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 30 s.');
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(30_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(asked).toBe(1);

		fireEvent.click(retry);

		await screen.findByRole('table', { name: 'Pipelines' });
		expect(asked).toBe(2);
	});

	it("WHEN Relay can't be reached THEN the network copy shows without a reference", async () => {
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, () =>
				HttpResponse.error(),
			),
		);

		renderPage();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(
			"Can't reach Relay. Check your connection.",
		);
		expect(alert).not.toHaveTextContent('Reference:');
	});

	it('WHEN the account has no pipelines and no filter is set THEN "No pipelines yet" links to a new import', async () => {
		answerPipelines(() => ({ items: [] }));

		renderPage();

		expect(await screen.findByText('No pipelines yet')).toBeVisible();
		expect(
			screen.getByText(
				'Start an Import and enrich, and each run shows up here as it goes.',
			),
		).toBeVisible();
		expect(
			screen.getByRole('link', { name: 'Start an import' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		expect(screen.queryByRole('table')).toBeNull();
		expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
		expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
	});

	it('WHEN no pipeline matches the status THEN "No pipelines match this filter" offers Clear filters, which drops the status from the URL, asks for every pipeline and moves focus to the filter', async () => {
		const searches = answerPipelines((params) =>
			params.has('status') ? { items: [] } : { items: [pipeline()] },
		);
		const { user, onUrlUpdate } = renderPage('?status=FAILED');

		expect(
			await screen.findByText('No pipelines match this filter'),
		).toBeVisible();
		expect(
			screen.getByText('Try another status, or clear the filters.'),
		).toBeVisible();
		expect(screen.queryByText('No pipelines yet')).toBeNull();

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		await screen.findByRole('table', { name: 'Pipelines' });
		expect(lastUrl(onUrlUpdate)).toBe('');
		expect(searches).toStrictEqual(['?status=FAILED', '']);
		expect(statusFilter()).toHaveTextContent('Any status');
		expect(statusFilter()).toHaveFocus();
	});

	it('WHEN the URL holds ?status=COMPLETED_WITH_ERRORS THEN the list is asked with it and the filter reads Completed with errors', async () => {
		const searches = answerPipelines(() => ({
			items: [pipeline({ status: 'COMPLETED_WITH_ERRORS' })],
		}));

		renderPage('?status=COMPLETED_WITH_ERRORS');

		await screen.findByRole('table', { name: 'Pipelines' });
		expect(searches).toStrictEqual(['?status=COMPLETED_WITH_ERRORS']);
		expect(statusFilter()).toHaveTextContent('Completed with errors');
	});

	it.each(['?status=bogus', '?status=completed', '?status=', '?status=DONE'])(
		'WHEN the URL holds an unknown status (%s) THEN nothing is sent for it, the filter reads Any status, and an empty list reads "No pipelines yet"',
		async (search) => {
			const searches = answerPipelines(() => ({ items: [] }));

			renderPage(search);

			expect(await screen.findByText('No pipelines yet')).toBeVisible();
			expect(searches).toStrictEqual(['']);
			expect(statusFilter()).toHaveTextContent('Any status');
		},
	);

	it('WHEN the Status filter opens THEN it offers Any status and the four pipeline statuses', async () => {
		answerPipelines();
		const { user } = renderPage();
		await screen.findByRole('table', { name: 'Pipelines' });

		await user.click(statusFilter());

		const listbox = await screen.findByRole('listbox');
		expect(
			within(listbox)
				.getAllByRole('option')
				.map((option) => option.textContent),
		).toStrictEqual([
			'Any status',
			'Running',
			'Completed',
			'Completed with errors',
			'Failed',
		]);
	});

	it('WHEN a status is picked THEN the URL gets it, the list is asked again from its first page, and what it shows is read out; Any status removes it', async () => {
		const searches = answerPipelines((params) =>
			params.get('status') === 'RUNNING'
				? { items: [] }
				: { items: [pipeline(), pipeline()], next: 'c1' },
		);
		const regions = watchLiveRegions();
		const { user, onUrlUpdate } = renderPage();
		await screen.findByRole('table', { name: 'Pipelines' });
		expect(screen.queryByText(/shown/)).toBeNull();

		await pick(user, 'Running');

		await waitFor(() => expect(lastUrl(onUrlUpdate)).toBe('status=RUNNING'));
		const none = await screen.findByText('No pipelines to show.');
		regions.expectReadOut(none, 'No pipelines to show.');
		expect(screen.getByText('No pipelines match this filter')).toBeVisible();

		await pick(user, 'Any status');

		await waitFor(() => expect(lastUrl(onUrlUpdate)).toBe(''));
		const shown = await screen.findByText('2 pipelines shown, more to load.');
		regions.expectReadOut(shown, '2 pipelines shown, more to load.');
		expect(searches).toStrictEqual(['', '?status=RUNNING']);
	});

	it('WHEN Load more is pressed under a status THEN the next page keeps it, its rows append, the arrival is read out, and focus moves to the new last row once the list ends', async () => {
		const [newest, oldest] = [
			pipeline({ status: 'COMPLETED' }),
			pipeline({ status: 'COMPLETED' }),
		];
		const olderPage = deferred<void>();
		const searches: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, async ({ request }) => {
				const url = new URL(request.url);
				searches.push(url.search);
				if (!url.searchParams.has('cursor')) return ok(page([newest], 'c1'));
				await olderPage.promise;
				return ok(page([oldest]));
			}),
		);
		const { user } = renderPage('?status=COMPLETED');
		await screen.findByRole('table', { name: 'Pipelines' });
		const loadMore = screen.getByRole('button', { name: 'Load more' });

		await user.click(loadMore);

		await waitFor(() => expect(loadMore).toHaveAttribute('aria-busy', 'true'));
		olderPage.resolve();
		await waitFor(() => expect(rows()).toHaveLength(2));
		expect(searches).toStrictEqual([
			'?status=COMPLETED',
			'?status=COMPLETED&cursor=c1',
		]);
		expect(viewLinks().map((each) => each.getAttribute('href'))).toStrictEqual(
			[newest, oldest].map(({ id }) => ROUTING_PATH.PIPELINE_DETAILS(id)),
		);
		expect(
			await screen.findByText('Loaded 1 more. Nothing more to load.'),
		).toHaveAttribute('role', 'status');
		expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
		await waitFor(() =>
			expect(rows()[1]).toContainElement(document.activeElement as HTMLElement),
		);
	});

	it('WHEN loading older pipelines fails THEN the rows stay, the error shows under them, and Load more asks for the same page again', async () => {
		let olderAsked = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, ({ request }) => {
				if (!new URL(request.url).searchParams.has('cursor')) {
					return ok(page([pipeline()], 'c1'));
				}
				olderAsked += 1;
				return olderAsked === 1
					? fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: ok(page([pipeline()]));
			}),
		);
		const { user } = renderPage();
		await screen.findByRole('table', { name: 'Pipelines' });

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		expect(await screen.findByRole('alert')).toHaveTextContent(
			`Reference: ${TEST_REQUEST_ID}`,
		);
		expect(rows()).toHaveLength(1);

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(() => expect(rows()).toHaveLength(2));
		await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
		expect(olderAsked).toBe(2);
	});

	it('WHEN the pipelines list is invalidated (a pipeline’s job moved) THEN the loaded pages are asked again and the rows show the new state', async () => {
		const subject = pipeline({ status: 'RUNNING' });
		const completed = pipeline({ id: subject.id, status: 'COMPLETED' });
		let finished = false;
		const searches = answerPipelines(() => ({
			items: [finished ? completed : subject],
		}));
		const { store } = renderPage();
		await screen.findByRole('table', { name: 'Pipelines' });
		expect(cellsOf(rows()[0])[1]).toBe('Running');

		finished = true;
		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Pipeline', id: LIST_TAG_ID }]),
			);
		});

		await waitFor(() => expect(cellsOf(rows()[0])[1]).toBe('Completed'));
		expect(within(rows()[0]).getByRole('img')).toHaveAccessibleName(
			/Summary: Done, recorded the pipeline as completed\.$/,
		);
		expect(searches).toStrictEqual(['', '']);
	});

	it('WHEN pipelines show THEN no total is written', async () => {
		answerPipelines(() => ({ items: [pipeline(), pipeline()], next: 'c1' }));

		const { container } = renderPage();

		await screen.findByRole('table', { name: 'Pipelines' });
		expect(container).not.toHaveTextContent(
			/\bof \d+ pipelines\b|showing|total/i,
		);
	});
});
