import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Job } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import {
	apiUrl,
	fail,
	ok,
	page,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { settle, waitForCountdown } from '@/__tests__/async';
import { job, type JobFixture, pipeline } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { ImportHistoryPage } from './import-history';

const SECOND_PAGE = 'page-2';
const MINUTE = 60_000;
const PIPELINE_ERROR = 'Couldn’t load its pipeline.';

type Imports = { jobs: Job[]; pipelines: Pipeline[] };

function standaloneImport(overrides: JobFixture<'import.csv'> = {}): Job {
	return job({ type: 'import.csv', status: 'SUCCEEDED', ...overrides });
}

function pipelineImport(run: Pipeline): Job {
	return job({ type: 'import.csv', status: 'SUCCEEDED', pipelineId: run.id });
}

function importsPage(
	count: number,
	hasPipeline: (index: number) => boolean,
): Imports {
	const pipelines: Pipeline[] = [];
	const jobs = Array.from({ length: count }, (_, index) => {
		if (!hasPipeline(index)) return standaloneImport();
		const run = pipeline({ status: 'COMPLETED' });
		pipelines.push(run);
		return pipelineImport(run);
	});
	return { jobs, pipelines };
}

function answerImports(first: Job[], next?: Job[]): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			return url.searchParams.get('cursor') === SECOND_PAGE
				? ok(page(next ?? []))
				: ok(page(first, next ? SECOND_PAGE : null));
		}),
	);
	return searches;
}

function answerPipelines(
	pipelines: Pipeline[],
	failFirst: ReadonlySet<string> = new Set(),
): string[] {
	const gets: string[] = [];
	const byId = new Map(pipelines.map((run) => [run.id, run]));
	server.use(
		http.get(`${apiUrl}/pipelines/:id`, ({ params }) => {
			const id = String(params.id);
			gets.push(id);
			const isFirstAsk = gets.filter((asked) => asked === id).length === 1;
			return failFirst.has(id) && isFirstAsk
				? fail(500, 'INTERNAL_ERROR', 'Internal server error')
				: ok(byId.get(id));
		}),
	);
	return gets;
}

function renderPage() {
	const user = userEvent.setup();
	const view = renderWithProviders(<ImportHistoryPage />, {
		preloadedState: signedInState(),
	});
	return { ...view, user };
}

const table = () => screen.getByRole('table', { name: 'Imports' });

const rows = () => within(table()).getAllByRole('row').slice(1);

function rowOf(subject: Job): HTMLElement {
	const link = within(table())
		.getAllByRole('link')
		.find(
			(element) =>
				element.getAttribute('href') ===
				(subject.pipelineId === null
					? ROUTING_PATH.JOB_DETAILS(subject.id)
					: ROUTING_PATH.PIPELINE_DETAILS(subject.pipelineId)),
		);
	const row = link?.closest('tr');
	if (!row) throw new Error(`no row for import ${subject.id}`);
	return row;
}

function cellsOf(row: HTMLElement): string[] {
	return within(row)
		.getAllByRole('cell')
		.map((cell) => cell.textContent ?? '');
}

const sorted = (ids: readonly string[]): string[] => [...ids].sort();

afterEach(() => {
	vi.useRealTimers();
});

describe('ImportHistoryPage', () => {
	it('WHEN the page opens THEN it is titled Imports, with a note on what it lists', async () => {
		answerImports([standaloneImport()]);

		renderPage();

		expect(
			screen.getByRole('heading', { level: 1, name: 'Imports' }),
		).toBeVisible();
		expect(
			screen.getByText(
				'Every CSV you’ve imported, newest first, with how each run went.',
			),
		).toBeVisible();
		expect(await screen.findByText('Import only')).toBeVisible();
	});

	it('WHEN the page opens THEN it asks for one page of 20 imports and GETs only the pipelines of its k imports that have one (HIST-01, M1)', async () => {
		const first = importsPage(20, (index) => index % 3 === 0);
		const searches = answerImports(first.jobs);
		const gets = answerPipelines(first.pipelines);

		renderPage();

		await waitFor(() =>
			expect(screen.getAllByText('Completed')).toHaveLength(7),
		);
		await act(settle);
		expect(searches).toStrictEqual(['?type=import.csv&limit=20']);
		expect(first.pipelines).toHaveLength(7);
		expect(sorted(gets)).toStrictEqual(
			sorted(first.pipelines.map(({ id }) => id)),
		);
		expect(rows()).toHaveLength(20);
	});

	it('WHEN Load more is pressed THEN only the next page is asked for and only its pipelines are fetched, never the earlier ones again (HIST-01, HIST-02)', async () => {
		const first = importsPage(20, (index) => index % 3 === 0);
		const second = importsPage(20, (index) => index % 4 === 0);
		const searches = answerImports(first.jobs, second.jobs);
		const gets = answerPipelines([...first.pipelines, ...second.pipelines]);
		const { user } = renderPage();
		await waitFor(() => expect(gets).toHaveLength(7));

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(() =>
			expect(screen.getAllByText('Completed')).toHaveLength(12),
		);
		await act(settle);
		expect(searches).toStrictEqual([
			'?type=import.csv&limit=20',
			`?type=import.csv&limit=20&cursor=${SECOND_PAGE}`,
		]);
		expect(sorted(gets.slice(7))).toStrictEqual(
			sorted(second.pipelines.map(({ id }) => id)),
		);
		expect(new Set(gets).size).toBe(gets.length);
		expect(rows()).toHaveLength(40);
		expect(
			screen.queryByRole('button', { name: 'Load more' }),
		).not.toBeInTheDocument();
	});

	it('WHEN the page sits open, regains focus, goes back online or is scrolled THEN nothing more is loaded until Load more is pressed (HIST-02)', async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const first = importsPage(20, (index) => index % 3 === 0);
		const searches = answerImports(
			first.jobs,
			importsPage(20, () => true).jobs,
		);
		const gets = answerPipelines(first.pipelines);
		renderPage();
		await waitFor(() => expect(gets).toHaveLength(7));

		fireEvent.focus(window);
		fireEvent(window, new Event('visibilitychange'));
		fireEvent(window, new Event('online'));
		fireEvent.scroll(window, { target: { scrollY: 100_000 } });
		await act(() => vi.advanceTimersByTimeAsync(10 * MINUTE));
		await act(settle);

		expect(searches).toStrictEqual(['?type=import.csv&limit=20']);
		expect(gets).toHaveLength(7);
		expect(rows()).toHaveLength(20);
		expect(screen.getByRole('button', { name: 'Load more' })).toBeEnabled();
	});

	it('WHEN an import ran without a pipeline THEN its row reads Import only with its job status and links to its job, and no pipeline is fetched for it (HIST-01)', async () => {
		const run = pipeline({ status: 'COMPLETED_WITH_ERRORS' });
		const standalone = standaloneImport({ status: 'DEAD_LETTERED' });
		const withPipeline = pipelineImport(run);
		answerImports([standalone, withPipeline]);
		const gets = answerPipelines([run]);

		renderPage();

		expect(await screen.findByText('Completed with errors')).toBeVisible();
		await act(settle);
		const standaloneRow = rowOf(standalone);
		expect(within(standaloneRow).getByText('Import only')).toBeVisible();
		expect(within(standaloneRow).getByText('Failed')).toBeVisible();
		expect(
			within(standaloneRow).getByRole('link', { name: /^View job for / }),
		).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(standalone.id));
		expect(
			within(rowOf(withPipeline)).getByRole('link', {
				name: /^View pipeline for /,
			}),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(run.id));
		expect(gets).toStrictEqual([run.id]);
	});

	it('WHEN imports load THEN each row shows its created time, kind, status, imported and invalid rows from its result, file and a link named after the row (HIST-01)', async () => {
		const createdAt = new Date(Date.now() - 3 * MINUTE).toISOString();
		const done = standaloneImport({ createdAt });
		const running = standaloneImport({ status: 'RUNNING', createdAt });
		answerImports([done, running]);

		renderPage();

		await screen.findByRole('table', { name: 'Imports' });
		expect(
			within(table())
				.getAllByRole('columnheader')
				.map((header) => header.textContent),
		).toStrictEqual([
			'Created',
			'Kind',
			'Status',
			'Imported',
			'Invalid rows',
			'File',
			'Details',
		]);
		const fileOf = (subject: Job) =>
			subject.type === 'import.csv' ? subject.payload.key.split('/')[2] : '';
		expect(cellsOf(rowOf(done))).toStrictEqual([
			'3 minutes ago',
			'Import only',
			'Done',
			'118',
			'2',
			fileOf(done),
			`View job for ${fileOf(done)}, started 3 minutes ago`,
		]);
		expect(cellsOf(rowOf(running))).toStrictEqual([
			'3 minutes ago',
			'Import only',
			'Running',
			'',
			'',
			fileOf(running),
			`View job for ${fileOf(running)}, started 3 minutes ago`,
		]);
	});

	it('WHEN one pipeline lookup fails THEN only its row shows the error, the others keep their status, and its Retry asks for that pipeline alone (HIST-01)', async () => {
		const runs = [
			pipeline({ status: 'COMPLETED' }),
			pipeline({ status: 'FAILED' }),
			pipeline({ status: 'RUNNING' }),
		];
		const imports = runs.map(pipelineImport);
		answerImports(imports);
		const gets = answerPipelines(runs, new Set([runs[1].id]));
		const { user } = renderPage();

		const brokenRow = await waitFor(() => {
			const row = rowOf(imports[1]);
			expect(within(row).getByText(PIPELINE_ERROR)).toBeVisible();
			return row;
		});
		expect(brokenRow).toHaveTextContent(
			`${PIPELINE_ERROR}Something went wrong. Please try again.Reference: ${TEST_REQUEST_ID}`,
		);
		expect(
			within(brokenRow).getByRole('link', { name: /^View pipeline for / }),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(runs[1].id));
		await waitFor(() =>
			expect(within(rowOf(imports[2])).getByText('Running')).toBeVisible(),
		);
		expect(within(rowOf(imports[0])).getByText('Completed')).toBeVisible();
		expect(screen.getAllByText(PIPELINE_ERROR)).toHaveLength(1);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(rows()).toHaveLength(3);

		await user.click(within(brokenRow).getByRole('button', { name: 'Retry' }));

		expect(await within(brokenRow).findByText('Failed')).toBeVisible();
		expect(
			within(brokenRow).queryByText(PIPELINE_ERROR),
		).not.toBeInTheDocument();
		expect(gets.filter((id) => id === runs[1].id)).toHaveLength(2);
		expect(gets).toHaveLength(4);
	});

	it("WHEN a row's Retry is pressed THEN its status shows as loading while its pipeline is asked again, and focus stays in its cell (HIST-01)", async () => {
		const run = pipeline({ status: 'COMPLETED' });
		const subject = pipelineImport(run);
		answerImports([subject]);
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		let asked = 0;
		server.use(
			http.get(`${apiUrl}/pipelines/:id`, async () => {
				asked += 1;
				if (asked === 1) {
					return fail(500, 'INTERNAL_ERROR', 'Internal server error');
				}
				await held;
				return ok(run);
			}),
		);
		const { user } = renderPage();
		const row = await waitFor(() => {
			const found = rowOf(subject);
			expect(within(found).getByText(PIPELINE_ERROR)).toBeVisible();
			return found;
		});

		await user.click(within(row).getByRole('button', { name: 'Retry' }));

		const loading = await within(row).findByText('Loading its pipeline…');
		expect(within(row).queryByText(PIPELINE_ERROR)).not.toBeInTheDocument();
		await waitFor(() => expect(loading.closest('td')).toHaveFocus());
		release();
		expect(await within(row).findByText('Completed')).toBeVisible();
	});

	it('WHEN the account has no imports THEN the empty state links to a new import and no pipeline is fetched (HIST-01)', async () => {
		answerImports([]);
		const gets = answerPipelines([]);

		renderPage();

		expect(await screen.findByText('No imports yet')).toBeVisible();
		expect(
			screen.getByRole('link', { name: 'Start an import' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		expect(gets).toStrictEqual([]);
	});

	it('WHEN the imports fail to load THEN the error shows with its reference and Retry asks again', async () => {
		let asked = 0;
		const done = standaloneImport();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => {
				asked += 1;
				return asked === 1
					? fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: ok(page([done]));
			}),
		);
		const { user } = renderPage();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(
			`Something went wrong. Please try again.Reference: ${TEST_REQUEST_ID}`,
		);

		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		expect(await screen.findByText('Import only')).toBeVisible();
		expect(asked).toBe(2);
	});

	it('WHEN the imports answer 429 with Retry-After THEN the wait counts down and Retry does nothing until it ends (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		let asked = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => {
				asked += 1;
				return fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '30' },
				});
			}),
		);
		renderPage();

		const alert = await screen.findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(30_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(asked).toBe(1);
	});

	it("WHEN a row's pipeline lookup answers 429 with Retry-After THEN the row counts the wait down without reading out each tick, and its Retry does nothing until it ends (X-429-01)", async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const run = pipeline({ status: 'COMPLETED' });
		const subject = pipelineImport(run);
		answerImports([subject]);
		const gets: string[] = [];
		server.use(
			http.get(`${apiUrl}/pipelines/:id`, ({ params }) => {
				gets.push(String(params.id));
				return gets.length === 1
					? fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
							headers: { 'Retry-After': '20' },
						})
					: ok(run);
			}),
		);
		renderPage();

		const row = await waitFor(() => {
			const found = rowOf(subject);
			expect(within(found).getByText(PIPELINE_ERROR)).toBeVisible();
			return found;
		});
		const retry = within(row).getByRole('button', { name: 'Retry' });
		expect(row).toHaveTextContent('Too many requests — try again in 20 s.');
		expect(
			within(row).getByText('Too many requests — try again in 20 s.'),
		).toHaveAttribute('aria-live', 'off');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(20_000));
		expect(row).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(gets).toHaveLength(1);

		fireEvent.click(retry);

		expect(await within(row).findByText('Completed')).toBeVisible();
		expect(gets).toHaveLength(2);
	});
});
