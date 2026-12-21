import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type AppStore, makeStore } from '@/app/store';

import type { Billing } from '@/entities/billing';
import type { Job } from '@/entities/job';
import {
	type Pipeline,
	pipelineApi,
	type PipelineJobCounts,
	refreshUnfinishedPipelines,
} from '@/entities/pipeline';

import { api, countJobEvent } from '@/shared/api';
import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { deferred, settle, waitForCountdown } from '@/__tests__/async';
import {
	billing,
	BILLING_STATES,
	fakeUuid,
	FIXTURE_TIMES,
	job,
	jobError,
	type JobFixture,
	jobUpdatedEvent,
	pipeline,
	pipelineSummary,
	startedPipeline,
	uploadSlip,
} from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { PipelinePage } from './pipeline';

const NEWER = '2026-12-02T09:00:00.000Z';
const OLDER = '2026-11-30T09:00:00.000Z';
const OTHER_PIPELINE_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const NOT_FOUND = "This pipeline doesn't exist, or isn't yours.";

const cursorFor = (pageNumber: number) => `page-${pageNumber}`;

function pageIndex(params: URLSearchParams): number {
	const cursor = params.get('cursor');
	return cursor === null ? 0 : Number(cursor.replace('page-', '')) - 1;
}

function answerPipeline(answer: () => Pipeline | Response): string[] {
	const gets: string[] = [];
	server.use(
		http.get(`${apiUrl}/pipelines/:id`, ({ params }) => {
			gets.push(String(params.id));
			const answered = answer();
			return answered instanceof Response ? answered : ok(answered);
		}),
	);
	return gets;
}

function importOf(
	subject: Pipeline,
	overrides: JobFixture<'import.csv'> = {},
): Job {
	return job({
		type: 'import.csv',
		status: 'SUCCEEDED',
		pipelineId: subject.id,
		...overrides,
		id: subject.importJobId,
	});
}

function answerImportJob(subject: Pipeline, importJob = importOf(subject)) {
	const gets: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(subject.importJobId)}`, () => {
			gets.push(subject.importJobId);
			return ok(importJob);
		}),
	);
	return gets;
}

type Pages = Partial<Record<string, Job[][]>>;

// Each type's pages in order; every page but the last says another one follows.
function answerDeadLetters(pagesByType: Pages = {}): URLSearchParams[] {
	const searches: URLSearchParams[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, ({ request }) => {
			const params = new URL(request.url).searchParams;
			searches.push(params);
			const pages = pagesByType[params.get('type') ?? ''] ?? [[]];
			const index = pageIndex(params);
			const next = index + 1 < pages.length ? cursorFor(index + 2) : null;
			return ok(page(pages[index] ?? [], next));
		}),
	);
	return searches;
}

function answerAiJobs(pages: Job[][], { endless = false } = {}) {
	const searches: URLSearchParams[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const params = new URL(request.url).searchParams;
			searches.push(params);
			const index = pageIndex(params);
			const next =
				endless || index + 1 < pages.length ? cursorFor(index + 2) : null;
			return ok(page(pages[index] ?? [], next));
		}),
	);
	return searches;
}

function deadBatch(
	type: 'ai.enrich' | 'image.process' | 'pipeline.finalize',
	pipelineId: string | null,
): Job {
	return job({
		type,
		status: 'DEAD_LETTERED',
		pipelineId,
		error: jobError('ATTEMPTS_EXHAUSTED', {
			message: 'A service the job calls is busy; retry after 60000 ms',
		}),
	});
}

function aiBatch(
	pipelineId: string | null,
	createdAt: string,
	estimatedCostUsd = 0,
): Job {
	return job({
		type: 'ai.enrich',
		status: 'SUCCEEDED',
		pipelineId,
		createdAt,
		modelUsage: { tokensIn: 100, tokensOut: 20, estimatedCostUsd },
	});
}

const filled = (count: number, make: () => Job): Job[] =>
	Array.from({ length: count }, make);

function renderPage(id: string, store?: AppStore) {
	return renderWithProviders(<PipelinePage id={id} />, {
		preloadedState: signedInState(),
		store,
	});
}

async function renderLoaded(subject: Pipeline, importJob?: Job) {
	answerPipeline(() => subject);
	answerImportJob(subject, importJob);
	const view = renderPage(subject.id);
	await screen.findByRole('heading', { level: 1, name: 'Pipeline' });
	return view;
}

const rateLimited = (retryAfter: number) =>
	fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
		headers: { 'Retry-After': String(retryAfter) },
	});

async function alertWith(text: string): Promise<HTMLElement> {
	const alert = (await screen.findAllByRole('alert')).find((element) =>
		element.textContent?.includes(text),
	);
	if (alert === undefined) throw new Error(`No alert says "${text}"`);
	return alert;
}

function answerBilling(answers: (() => Billing | Response)[]): {
	reads: () => number;
} {
	let reads = 0;
	server.use(
		http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () => {
			reads += 1;
			const answered = answers[Math.min(reads, answers.length) - 1]();
			return answered instanceof Response ? answered : ok(answered);
		}),
	);
	return { reads: () => reads };
}

const FREE_ALLOWANCE =
	BILLING_STATES.freeNeverSubscribed.limits.aiProductsPerMonth;

const freeWithAiUsed = (aiProducts: number, fixture: Partial<Billing> = {}) =>
	billing({
		...fixture,
		usage: { ...BILLING_STATES.freeNeverSubscribed.usage, aiProducts },
	});

beforeEach(() => {
	answerBilling([() => BILLING_STATES.freeNeverSubscribed]);
});

afterEach(() => {
	vi.useRealTimers();
});

const track = () => screen.getByRole('list', { name: 'Pipeline stages' });

const trackStop = (title: string) =>
	within(track())
		.getAllByRole('listitem')
		.find((item) => item.firstElementChild?.textContent === title);

function stageItem(title: string): HTMLElement {
	const list = screen.getByRole('list', { name: 'Stage details' });
	const item = within(list).getByRole('heading', { name: title }).closest('li');
	if (item === null) throw new Error(`No stage named ${title}`);
	return item;
}

describe('PipelinePage: not found — PIPE-12, X-VAL-03', () => {
	it('WHEN the id isn’t a UUID THEN the not-found state shows and nothing is asked', async () => {
		const gets = answerPipeline(() => pipeline());

		renderPage('not-a-uuid');

		expect(
			screen.getByRole('heading', { level: 1, name: 'Pipeline not found' }),
		).toBeInTheDocument();
		expect(screen.getByText(NOT_FOUND)).toBeInTheDocument();
		await act(settle);
		expect(gets).toStrictEqual([]);
	});

	it('WHEN the API answers 404 PIPELINE_NOT_FOUND THEN the not-found state shows', async () => {
		const missing = pipeline();
		answerPipeline(() => fail(404, 'PIPELINE_NOT_FOUND', 'Pipeline not found'));

		renderPage(missing.id);

		expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
		expect(screen.getByText('Pipeline not found')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
	});

	it('WHEN a shown pipeline answers 404 on its next refetch THEN the not-found state replaces it', async () => {
		const subject = pipeline({ status: 'RUNNING' });
		let gone = false;
		answerPipeline(() =>
			gone ? fail(404, 'PIPELINE_NOT_FOUND', 'Pipeline not found') : subject,
		);
		answerImportJob(subject);
		answerAiJobs([[]]);
		const { store } = renderPage(subject.id);
		await screen.findByRole('heading', { level: 1, name: 'Pipeline' });

		gone = true;
		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Pipeline', id: subject.id }]),
			);
		});

		expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
		expect(screen.queryByRole('list', { name: 'Pipeline stages' })).toBeNull();
	});
});

describe('PipelinePage: errors — X-STATE-01', () => {
	it('WHEN Retry is pressed in the error THEN the placeholders show while the pipeline is read again', async () => {
		const user = userEvent.setup();
		const subject = pipeline({ status: 'RUNNING' });
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		let broken = true;
		server.use(
			http.get(`${apiUrl}/pipelines/:id`, async () => {
				if (broken) return fail(500, 'INTERNAL_ERROR', 'Internal error');
				await held;
				return ok(subject);
			}),
		);
		answerImportJob(subject);
		answerAiJobs([[]]);
		renderPage(subject.id);
		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Something went wrong. Please try again.');

		broken = false;
		const regions = watchLiveRegions();
		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		regions.expectReadOut(
			await screen.findByText('Loading pipeline…'),
			'Loading pipeline…',
		);
		expect(screen.queryByRole('alert')).toBeNull();
		release();
		expect(
			await screen.findByRole('heading', { level: 1, name: 'Pipeline' }),
		).toBeInTheDocument();
	});
});

describe('PipelinePage: the import job — PIPE-01, X-STATE-01', () => {
	it('WHEN the import job can’t be read THEN its error shows under the stages, and Retry brings the import’s results', async () => {
		const user = userEvent.setup();
		const subject = pipeline({ status: 'RUNNING' });
		let broken = true;
		answerPipeline(() => subject);
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(subject.importJobId)}`, () =>
				broken
					? fail(500, 'INTERNAL_ERROR', 'Internal error')
					: ok(importOf(subject)),
			),
		);
		answerAiJobs([[]]);
		renderPage(subject.id);

		const alert = await alertWith("Couldn't load the import job.");
		expect(alert).toHaveTextContent('Something went wrong. Please try again.');
		expect(alert).toHaveTextContent(/Reference: /);
		expect(within(stageItem('Import')).queryByText('Imported')).toBeNull();

		broken = false;
		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		expect(
			await within(stageItem('Import')).findByText('Imported'),
		).toBeInTheDocument();
		expect(screen.queryByRole('alert')).toBeNull();
	});
});

describe('PipelinePage: the import job loading', () => {
	it('WHEN a finished pipeline’s import job is still loading THEN the Import section holds placeholders for the samples and the download only, and the summary below doesn’t wait for it', async () => {
		const subject = pipeline({ status: 'COMPLETED' });
		const importJob = deferred();
		answerPipeline(() => subject);
		answerAiJobs([[]]);
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.BY_ID(subject.importJobId)}`,
				async () => {
					await importJob.promise;
					return ok(importOf(subject));
				},
			),
		);
		renderPage(subject.id);

		await screen.findByRole('heading', { level: 2, name: 'Summary' });
		const stage = stageItem('Import');
		expect(
			stage.querySelectorAll('[aria-hidden="true"] [data-slot="skeleton"]'),
		).toHaveLength(2);

		importJob.resolve();

		expect(
			await within(stage).findByRole('button', {
				name: 'Download error report',
			}),
		).toBeInTheDocument();
		expect(within(stage).getByRole('group')).toHaveTextContent(
			'Sample bad rows',
		);
		expect(within(stage).queryByText('Imported')).toBeNull();
		expect(stage.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(0);
	});
});

describe('PipelinePage: rate limited — X-429-01', () => {
	it('WHEN the pipeline answers 429 with Retry-After THEN the wait counts down and Retry does nothing until it ends', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const subject = pipeline();
		const gets = answerPipeline(() => rateLimited(12));
		renderPage(subject.id);

		const alert = await screen.findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 12 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		const before = gets.length;
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(12_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(gets).toHaveLength(before);
	});

	it('WHEN the failed-batch scan answers 429 with Retry-After THEN its error counts the wait down with Retry disabled', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const subject = pipeline({
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 4, DEAD_LETTERED: 1 },
			},
		});
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () =>
				rateLimited(25),
			),
		);
		await renderLoaded(subject);

		const alert = await alertWith("Couldn't load the failed batches.");
		expect(alert).toHaveTextContent('Too many requests — try again in 25 s.');
		expect(
			within(alert).getByRole('button', { name: 'Retry' }),
		).toHaveAttribute('aria-disabled', 'true');
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(5_000));
		expect(alert).toHaveTextContent('Too many requests — try again in 20 s.');
	});

	it('WHEN the summary-step lookup answers 429 with Retry-After THEN its error counts the wait down with Retry disabled', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const subject = pipeline({
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'pipeline.finalize': { DEAD_LETTERED: 1 },
			},
		});
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () =>
				rateLimited(40),
			),
		);
		await renderLoaded(subject);

		const alert = await alertWith("Couldn't look up the failed summary step.");
		expect(alert).toHaveTextContent('Too many requests — try again in 40 s.');
		expect(
			within(alert).getByRole('button', { name: 'Retry' }),
		).toHaveAttribute('aria-disabled', 'true');
	});
});

describe('PipelinePage: header, stages and summary — PIPE-01, PIPE-06, PIPE-16', () => {
	it('WHEN a finished pipeline loads THEN the header, the summary and only what the summary lacks of each stage show', async () => {
		const subject = pipeline({ status: 'COMPLETED_WITH_ERRORS' });
		const importGets = answerImportJob(subject);
		answerPipeline(() => subject);
		answerDeadLetters();
		answerAiJobs([[aiBatch(null, OLDER)]]);

		renderPage(subject.id);

		const title = await screen.findByRole('heading', {
			level: 1,
			name: 'Pipeline',
		});
		const header = title.closest('header');
		if (header === null) throw new Error('No page header');
		expect(title.nextElementSibling).toHaveTextContent('Completed with errors');
		expect(
			within(header)
				.getByRole('list', { name: 'Pipeline stages' })
				.compareDocumentPosition(within(header).getByText('Created')) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		expect(trackStop('Summary')).toHaveTextContent(
			'SummaryCompleted with errors',
		);
		expect(screen.getByText('Created')).toBeInTheDocument();
		expect(screen.getByText('Finished')).toBeInTheDocument();
		expect(screen.getByText(subject.correlationId)).toBeInTheDocument();
		expect(
			screen.getByRole('link', { name: 'View import job' }),
		).toHaveAttribute('href', `/jobs/${subject.importJobId}`);

		const importStage = stageItem('Import');
		expect(
			await within(importStage).findByRole('button', {
				name: 'Download error report',
			}),
		).toBeInTheDocument();
		expect(within(importStage).queryByText('Imported')).toBeNull();
		expect(importGets).toStrictEqual([subject.importJobId]);
		expect(stageItem('AI enrichment')).toHaveTextContent(
			/^AI enrichmentProducts from a failed image batch weren’t enriched\.$/,
		);
		expect(
			within(screen.getByRole('list', { name: 'Stage details' })).queryByRole(
				'heading',
				{ name: 'Images' },
			),
		).toBeNull();
		expect(screen.getAllByText('Imported')).toHaveLength(1);

		const summary = screen.getByRole('region', { name: 'Summary' });
		expect(
			within(summary).getByText(
				'Products are counted only from batches that succeeded.',
			),
		).toBeInTheDocument();
		expect(within(summary).getByText('98')).toBeInTheDocument();
		expect(within(summary).getByText('79')).toBeInTheDocument();
	});

	it('WHEN a run finished cleanly THEN the summary is its only record: no stage details and no Stages heading', async () => {
		const subject = pipeline({
			status: 'COMPLETED',
			summary: {
				...pipelineSummary('COMPLETED'),
				import: { rows: 118, imported: 118, invalid: 0 },
			},
		});
		const importGets = answerImportJob(
			subject,
			importOf(subject, {
				result: { rows: 118, imported: 118, invalid: 0, invalidSamples: [] },
			}),
		);
		answerPipeline(() => subject);
		answerAiJobs([[aiBatch(null, OLDER)]]);

		renderPage(subject.id);

		const summary = await screen.findByRole('region', { name: 'Summary' });
		expect(within(summary).getAllByText('Batches')).toHaveLength(2);
		await waitFor(() => expect(importGets).toHaveLength(1));
		await settle();
		expect(
			screen.queryByRole('list', { name: 'Stage details' }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole('heading', { level: 2, name: 'Stages' }),
		).not.toBeInTheDocument();
		expect(screen.getAllByText('Rows read')).toHaveLength(1);
	});

	it('WHEN the pipeline is running THEN there is no summary, no finish time and no AI cost scan', async () => {
		const subject = pipeline({ status: 'RUNNING' });
		const aiSearches = answerAiJobs([[]]);

		await renderLoaded(subject);
		await act(settle);

		expect(screen.queryByRole('region', { name: 'Summary' })).toBeNull();
		expect(screen.queryByText('Finished')).toBeNull();
		expect(aiSearches).toStrictEqual([]);
	});

	it('WHEN a job event refreshes the running pipeline THEN the stages re-render with the new counts (PIPE-08)', async () => {
		let jobs: PipelineJobCounts = {
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { SUCCEEDED: 2, RUNNING: 1, QUEUED: 3 },
		};
		const base = pipeline({ status: 'RUNNING' });
		const gets = answerPipeline(() => ({ ...base, jobs }));
		answerImportJob(base);
		const { store } = renderPage(base.id);
		expect(
			await within(
				await screen.findByRole('list', { name: 'Stage details' }),
			).findByText('2 of 6 batches done'),
		).toBeInTheDocument();
		expect(trackStop('AI enrichment')).toHaveTextContent(
			'AI enrichment2 of 6 batches',
		);

		jobs = {
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { SUCCEEDED: 5, RUNNING: 1 },
		};
		const tags = store.dispatch(
			refreshUnfinishedPipelines(
				jobUpdatedEvent(job({ type: 'ai.enrich', status: 'SUCCEEDED' })),
			),
		);
		act(() => {
			store.dispatch(api.util.invalidateTags(tags));
		});

		expect(
			await within(stageItem('AI enrichment')).findByText(
				'5 of 6 batches done',
			),
		).toBeInTheDocument();
		expect(trackStop('AI enrichment')).toHaveTextContent(
			'AI enrichment5 of 6 batches',
		);
		expect(gets).toHaveLength(2);
	});
});

describe('PipelinePage: a FAILED pipeline — PIPE-07, U13', () => {
	it('WHEN the pipeline failed THEN it offers a new import and no retry', async () => {
		const subject = pipeline({ status: 'FAILED' });
		const deadSearches = answerDeadLetters();
		answerAiJobs([[]]);

		await renderLoaded(
			subject,
			importOf(subject, {
				status: 'DEAD_LETTERED',
				error: jobError('TERMINAL_FAILURE', {
					message: 'The file has no sku, price column',
				}),
			}),
		);

		expect(screen.getByText('This pipeline failed')).toBeInTheDocument();
		expect(
			screen.getByRole('link', { name: 'Start a new import' }),
		).toHaveAttribute('href', '/imports/new');
		await waitFor(() =>
			expect(
				within(stageItem('Import')).getByText(
					'The file has no sku, price column',
				),
			).toBeInTheDocument(),
		);
		expect(
			screen.queryByRole('button', { name: /retry|start over|cancel/i }),
		).toBeNull();
		await act(settle);
		expect(deadSearches).toStrictEqual([]);
	});

	it('WHEN the pipeline failed THEN its stage titles sit under a Stages heading, not under the failure notice', async () => {
		const subject = pipeline({ status: 'FAILED' });
		answerDeadLetters();
		answerAiJobs([[]]);

		await renderLoaded(subject);

		const outline = screen
			.getAllByRole('heading')
			.map((heading) => `${heading.tagName} ${heading.textContent}`);
		expect(outline.slice(0, 4)).toStrictEqual([
			'H1 Pipeline',
			'H2 This pipeline failed',
			'H2 Stages',
			'H3 Import',
		]);
	});

	it('WHEN an all-bad import fails the pipeline before the start’s answer is handled THEN the page opened after it turns FAILED without a reload (PIPE-08)', async () => {
		const store = makeStore(signedInState());
		const { replayed: _replayed, ...answered } = startedPipeline();
		const failed: Pipeline = {
			...answered,
			status: 'FAILED',
			jobs: {
				'import.csv': { DEAD_LETTERED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			summary: pipelineSummary('FAILED'),
			finishedAt: FIXTURE_TIMES.finished,
		};
		const deadImport = importOf(failed, {
			status: 'DEAD_LETTERED',
			error: jobError('TERMINAL_FAILURE', {
				message: 'Most of the first rows are invalid',
			}),
		});
		const finalize = job({
			type: 'pipeline.finalize',
			status: 'SUCCEEDED',
			pipelineId: failed.id,
		});
		let releaseStart: () => void = () => {};
		const startHeld = new Promise<void>((resolve) => {
			releaseStart = resolve;
		});
		const starts: string[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`, async () => {
				starts.push(answered.id);
				await startHeld;
				return ok({ ...answered, replayed: false }, { status: 202 });
			}),
		);
		let releaseRead: () => void = () => {};
		const readHeld = new Promise<void>((resolve) => {
			releaseRead = resolve;
		});
		const gets: string[] = [];
		server.use(
			http.get(`${apiUrl}/pipelines/:id`, async ({ params }) => {
				gets.push(String(params.id));
				await readHeld;
				return ok(failed);
			}),
		);
		answerImportJob(failed, deadImport);
		answerDeadLetters();
		answerAiJobs([[]]);

		const started = store.dispatch(
			pipelineApi.endpoints.startPipeline.initiate({
				key: uploadSlip().key,
				idempotencyKey: fakeUuid(),
			}),
		);
		await waitFor(() => expect(starts).toHaveLength(1));
		for (const event of [
			jobUpdatedEvent(deadImport, { status: 'RUNNING' }),
			jobUpdatedEvent(deadImport),
			jobUpdatedEvent(finalize, { status: 'RUNNING' }),
			jobUpdatedEvent(finalize),
		]) {
			countJobEvent();
			store.dispatch(refreshUnfinishedPipelines(event));
		}
		releaseStart();
		await act(async () => {
			await started;
		});
		renderPage(answered.id, store);

		await screen.findByRole('heading', { level: 1, name: 'Pipeline' });
		expect(screen.queryByText('This pipeline failed')).toBeNull();

		releaseRead();
		expect(await screen.findByText('This pipeline failed')).toBeInTheDocument();
		expect(gets).toStrictEqual([answered.id]);
	});
});

describe('PipelinePage: failed batches — PIPE-09, PIPE-14, PIPE-15, U11, M2', () => {
	it('WHEN no stage has a dead letter THEN no scan is sent, even with a cancelled batch', async () => {
		const subject = pipeline({
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 5 },
				'image.process': { SUCCEEDED: 2, CANCELLED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		});
		const deadSearches = answerDeadLetters();
		answerAiJobs([[aiBatch(null, OLDER)]]);

		await renderLoaded(subject);
		await act(settle);

		expect(deadSearches).toStrictEqual([]);
		expect(
			screen.queryByRole('heading', { name: 'Failed batches' }),
		).toBeNull();
	});

	it('WHEN AI batches dead-lettered THEN the scan sends deadLetteredFrom and limit=100, keeps this pipeline’s rows and stops at the count', async () => {
		const subject = pipeline({
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 4, DEAD_LETTERED: 2 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		});
		const others = () => deadBatch('ai.enrich', OTHER_PIPELINE_ID);
		const first = deadBatch('ai.enrich', subject.id);
		const second = deadBatch('ai.enrich', subject.id);
		const deadSearches = answerDeadLetters({
			'ai.enrich': [
				[...filled(99, others), first],
				[second, ...filled(99, others)],
				filled(100, () => deadBatch('ai.enrich', subject.id)),
			],
		});
		answerAiJobs([[aiBatch(null, OLDER)]]);

		await renderLoaded(subject);

		const table = await screen.findByRole('table', {
			name: 'Failed AI enrichment batches',
		});
		await waitFor(() =>
			expect(
				within(table).getAllByRole('button', { name: /^Retry the / }),
			).toHaveLength(2),
		);
		await act(settle);

		expect(
			within(table)
				.queryAllByRole('link')
				.map((link) => link.getAttribute('href')),
		).not.toContain(ROUTING_PATH.PIPELINE_DETAILS(subject.id));
		expect(
			within(table).queryByRole('link', { name: /^View pipeline/ }),
		).toBeNull();

		expect(deadSearches).toHaveLength(2);
		for (const params of deadSearches) {
			expect(params.get('type')).toBe('ai.enrich');
			expect(params.get('deadLetteredFrom')).toBe(subject.createdAt);
			expect(params.get('limit')).toBe('100');
		}
		expect(deadSearches[1]?.get('cursor')).toBe(cursorFor(2));
		expect(
			screen.getByText('Found by scanning recent failures.'),
		).toBeInTheDocument();
		expect(
			screen.getByText(
				"Once a pipeline has finished, retrying a batch updates its products, but not the pipeline's status or summary.",
			),
		).toBeInTheDocument();
		expect(
			screen.getByText(/A retried batch counts against your limits/),
		).toBeInTheDocument();
	});

	it('WHEN 5 pages hold none of the pipeline’s dead letters THEN the scan stops and points to Failed jobs', async () => {
		const subject = pipeline({
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { SUCCEEDED: 2, DEAD_LETTERED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		});
		const pageOfOthers = () =>
			filled(100, () => deadBatch('image.process', OTHER_PIPELINE_ID));
		const deadSearches = answerDeadLetters({
			'image.process': Array.from({ length: 6 }, pageOfOthers),
		});

		await renderLoaded(subject);

		expect(
			await screen.findByText(
				/Found 0 of 1 failed batch among the failures the page scanned/,
			),
		).toBeInTheDocument();
		await act(settle);
		expect(deadSearches).toHaveLength(5);
		expect(screen.getByRole('link', { name: 'Failed jobs' })).toHaveAttribute(
			'href',
			'/failed',
		);
	});
});

describe('PipelinePage: the summary step — PIPE-11', () => {
	it('WHILE the failed summary step is looked up THEN screen readers hear "Looking up the failed summary step…"', async () => {
		const subject = pipeline({
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'pipeline.finalize': { DEAD_LETTERED: 1 },
			},
		});
		const held = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, async () => {
				await held.promise;
				return ok(page([]));
			}),
		);
		const regions = watchLiveRegions();

		await renderLoaded(subject);

		const summary = stageItem('Summary');
		regions.expectReadOut(
			await within(summary).findByText('Looking up the failed summary step…'),
			'Looking up the failed summary step…',
		);
		held.resolve();
		expect(
			await within(summary).findByText(/wasn't found among recent failures/),
		).toBeInTheDocument();
	});

	it('WHEN the summary step dead-lettered THEN its Retry is the pipeline.finalize dead letter of this pipeline', async () => {
		const user = userEvent.setup();
		const subject = pipeline({
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'pipeline.finalize': { DEAD_LETTERED: 1 },
			},
		});
		const step = deadBatch('pipeline.finalize', subject.id);
		const deadSearches = answerDeadLetters({
			'pipeline.finalize': [
				[deadBatch('pipeline.finalize', OTHER_PIPELINE_ID), step],
			],
		});
		const retried: string[] = [];
		server.use(
			http.post(`${apiUrl}/jobs/:id/retry`, ({ params }) => {
				retried.push(String(params.id));
				return ok(
					{ ...step, status: 'QUEUED', attempts: 0, error: null },
					{ status: 202 },
				);
			}),
		);

		await renderLoaded(subject);

		expect(trackStop('Summary')).toHaveTextContent(
			'SummarySummary step failed',
		);
		const summary = stageItem('Summary');
		expect(
			within(summary).getByText(
				'The summary step failed. Until it is retried, the pipeline stays running and no new import can start.',
			),
		).toBeInTheDocument();
		await user.click(
			await within(summary).findByRole('button', { name: 'Retry' }),
		);

		await waitFor(() => expect(retried).toStrictEqual([step.id]));
		expect(deadSearches[0]?.get('type')).toBe('pipeline.finalize');
		expect(deadSearches[0]?.get('deadLetteredFrom')).toBe(subject.createdAt);
	});
});

describe('PipelinePage: AI cost — PIPE-10, M2', () => {
	const finished = () =>
		pipeline({
			status: 'COMPLETED',
			createdAt: FIXTURE_TIMES.created,
		});

	it('WHEN the scan reaches a job older than the pipeline THEN it stops there and shows the estimate', async () => {
		const subject = finished();
		const aiSearches = answerAiJobs(
			[
				filled(100, () => aiBatch(OTHER_PIPELINE_ID, NEWER, 0.5)),
				[
					aiBatch(subject.id, NEWER, 0.0012),
					aiBatch(subject.id, NEWER, 0.0012),
					aiBatch(null, OLDER, 0.25),
				],
			],
			{ endless: true },
		);

		await renderLoaded(subject);

		const summary = await screen.findByRole('region', { name: 'Summary' });
		expect(await within(summary).findByText('$0.0024')).toBeInTheDocument();
		expect(within(summary).getByText('AI cost (estimate)')).toBeInTheDocument();
		await act(settle);
		expect(aiSearches).toHaveLength(2);
		for (const params of aiSearches) {
			expect(params.get('type')).toBe('ai.enrich');
			expect(params.get('limit')).toBe('100');
		}
	});

	it('WHEN the pipeline’s 301 AI batches fill 3 pages and the last one and the older job are on a short fourth THEN the cost of all 301 shows', async () => {
		const subject = finished();
		const aiSearches = answerAiJobs(
			[
				...Array.from({ length: 3 }, () =>
					filled(100, () => aiBatch(subject.id, NEWER, 0.0012)),
				),
				[aiBatch(subject.id, NEWER, 0.0012), aiBatch(null, OLDER, 0.25)],
			],
			{ endless: true },
		);

		await renderLoaded(subject);

		const summary = await screen.findByRole('region', { name: 'Summary' });
		expect(await within(summary).findByText('$0.3612')).toBeInTheDocument();
		await act(settle);
		expect(aiSearches).toHaveLength(4);
		expect(within(summary).queryByText(/The AI cost isn't shown/)).toBeNull();
	});

	it('WHEN 4 full pages are all newer than the pipeline THEN it stops after 4 pages and no cost is rendered', async () => {
		const subject = finished();
		const aiSearches = answerAiJobs(
			Array.from({ length: 5 }, () =>
				filled(100, () => aiBatch(subject.id, NEWER, 0.0012)),
			),
			{ endless: true },
		);

		await renderLoaded(subject);

		const summary = await screen.findByRole('region', { name: 'Summary' });
		expect(
			await within(summary).findByText(/The AI cost isn't shown/),
		).toBeInTheDocument();
		await act(settle);
		expect(aiSearches).toHaveLength(4);
		expect(within(summary).queryByText('AI cost (estimate)')).toBeNull();
		expect(within(summary).queryByText(/\$/)).toBeNull();
	});

	it('WHEN the pipeline’s AI batches cost nothing THEN no cost shows', async () => {
		const subject = finished();
		answerAiJobs([[aiBatch(subject.id, NEWER, 0), aiBatch(null, OLDER, 0.3)]]);

		await renderLoaded(subject);
		await act(settle);

		const summary = screen.getByRole('region', { name: 'Summary' });
		expect(within(summary).queryByText('AI cost (estimate)')).toBeNull();
		expect(within(summary).queryByText(/The AI cost isn't shown/)).toBeNull();
	});
});

describe('PipelinePage: the AI allowance banner', () => {
	const ALLOWANCE_USED =
		"This month's AI allowance is used. Upgrade for 5,000 a month.";

	const banner = () => screen.queryByText(/AI allowance is used/);

	it.each([
		['at', FREE_ALLOWANCE],
		['past', FREE_ALLOWANCE + 40],
	])(
		'WHEN Free’s AI products are %s the allowance THEN the banner says so and links to billing for Pro’s 5,000',
		async (_where, aiProducts) => {
			answerBilling([() => freeWithAiUsed(aiProducts)]);

			await renderLoaded(pipeline({ status: 'RUNNING' }));

			const shown = await screen.findByText(/AI allowance is used/);
			expect(shown).toHaveTextContent(ALLOWANCE_USED);
			expect(
				within(shown).getByRole('link', { name: 'Upgrade for 5,000 a month' }),
			).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);
		},
	);

	it('WHEN Free’s AI products are one under the allowance THEN no banner', async () => {
		const reads = answerBilling([() => freeWithAiUsed(FREE_ALLOWANCE - 1)]);

		await renderLoaded(pipeline({ status: 'RUNNING' }));
		await waitFor(() => expect(reads.reads()).toBe(1));
		await act(settle);

		expect(banner()).not.toBeInTheDocument();
	});

	it('WHEN Pro’s AI products reach Pro’s allowance THEN no banner: there is nothing to upgrade to', async () => {
		const { proRenewing } = BILLING_STATES;
		const reads = answerBilling([
			() =>
				billing({
					...proRenewing,
					usage: {
						...proRenewing.usage,
						aiProducts: proRenewing.limits.aiProductsPerMonth,
					},
				}),
		]);

		await renderLoaded(pipeline({ status: 'RUNNING' }));
		await waitFor(() => expect(reads.reads()).toBe(1));
		await act(settle);

		expect(banner()).not.toBeInTheDocument();
	});

	it('WHEN billing is off on the server THEN the banner says the allowance is used, with no upgrade offer or link', async () => {
		answerBilling([
			() => freeWithAiUsed(FREE_ALLOWANCE, { billingEnabled: false }),
		]);

		await renderLoaded(pipeline({ status: 'RUNNING' }));

		const shown = await screen.findByText(/AI allowance is used/);
		expect(shown).toHaveTextContent(/^This month's AI allowance is used\.$/);
		expect(within(shown).queryByRole('link')).not.toBeInTheDocument();
	});

	it('WHEN GET /billing is still on its way THEN the pipeline shows without a banner, and the banner follows the answer', async () => {
		const held = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, async () => {
				await held.promise;
				return ok(freeWithAiUsed(FREE_ALLOWANCE));
			}),
		);

		await renderLoaded(pipeline({ status: 'RUNNING' }));

		expect(
			screen.getByRole('list', { name: 'Pipeline stages' }),
		).toBeInTheDocument();
		expect(banner()).not.toBeInTheDocument();

		held.resolve();
		expect(await screen.findByText(/AI allowance is used/)).toBeVisible();
	});

	it('WHEN GET /billing fails THEN no banner and no error: the pipeline page is unaffected', async () => {
		const reads = answerBilling([
			() => fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		]);

		await renderLoaded(pipeline({ status: 'RUNNING' }));
		await waitFor(() => expect(reads.reads()).toBe(1));
		await act(settle);

		expect(banner()).not.toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(
			screen.getByRole('list', { name: 'Pipeline stages' }),
		).toBeInTheDocument();
	});

	it('WHEN billing is invalidated, as an AI batch’s event does, and the allowance is now used THEN the banner appears without a reload', async () => {
		const reads = answerBilling([
			() => freeWithAiUsed(FREE_ALLOWANCE - 10),
			() => freeWithAiUsed(FREE_ALLOWANCE),
		]);
		const { store } = await renderLoaded(pipeline({ status: 'RUNNING' }));
		await waitFor(() => expect(reads.reads()).toBe(1));
		expect(banner()).not.toBeInTheDocument();

		act(() => {
			store.dispatch(api.util.invalidateTags(['Billing']));
		});

		expect(await screen.findByText(/AI allowance is used/)).toBeVisible();
		expect(reads.reads()).toBe(2);
	});

	it('WHEN the pipeline doesn’t exist THEN no banner, even with the allowance used', async () => {
		answerBilling([() => freeWithAiUsed(FREE_ALLOWANCE)]);

		renderPage('not-a-uuid');
		await act(settle);

		expect(banner()).not.toBeInTheDocument();
	});
});
