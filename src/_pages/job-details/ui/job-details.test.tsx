import { StrictMode } from 'react';
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type AppStore, makeStore } from '@/app/store';

import {
	applyJobEvent,
	type Job,
	jobApi,
	type JobUpdatedEvent,
} from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import { api, type InvalidationTag } from '@/shared/api';
import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';
import { formatDateTime } from '@/shared/lib';

import { deferred, settle, waitForCountdown } from '@/__tests__/async';
import {
	fakeUuid,
	FIXTURE_TIMES,
	job,
	jobError,
	jobUpdatedEvent,
	pipeline,
	submittedJob,
} from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { renderWithProviders } from '@/__tests__/test-utils';

import { JobDetailsPage } from './job-details';

const PIPELINE_ID = '3f1e2d4c-5b6a-4798-8a9b-0c1d2e3f4a5b';
const REQUEST_ID = '0c8f2a6e-1b3d-4e5f-9a7b-6c5d4e3f2a1b';
const LATER = '2026-12-01T09:00:06.000Z';

const NOT_FOUND = "This job doesn't exist, or isn't yours.";
const FAILED_PIPELINE_WARNING =
	"This import's pipeline failed, so retrying saves the products but starts no batches. Start a new import instead.";
const MAYBE_FAILED_PIPELINE_WARNING =
	"If this import's pipeline failed, retrying saves the products but starts no batches. Start a new import instead.";

type Answer = Job | (() => Response | Promise<Response>);

function answerJob(id: string, answer: Answer): string[] {
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(id)}`, () => {
			reads.push(id);
			return typeof answer === 'function' ? answer() : ok(answer);
		}),
	);
	return reads;
}

function answerPipeline(
	answer: Pipeline | (() => Response | Promise<Response>),
): string[] {
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(PIPELINE_ID)}`, () => {
			reads.push(PIPELINE_ID);
			return typeof answer === 'function' ? answer() : ok(answer);
		}),
	);
	return reads;
}

function answerRetry(dead: Job): string[] {
	const searches: string[] = [];
	server.use(
		http.post(`${apiUrl}${API_ROUTES.JOBS.RETRY(dead.id)}`, ({ request }) => {
			searches.push(new URL(request.url).search);
			return ok(
				{
					...dead,
					status: 'QUEUED',
					attempts: 0,
					error: null,
					progress: null,
					startedAt: null,
					finishedAt: null,
					updatedAt: LATER,
				},
				{ status: 202 },
			);
		}),
	);
	return searches;
}

function renderPage(id: string, store?: AppStore) {
	const user = userEvent.setup();
	const view = renderWithProviders(
		<StrictMode>
			<JobDetailsPage id={id} />
		</StrictMode>,
		{ store },
	);
	return { ...view, user };
}

const title = (name: string) =>
	screen.findByRole('heading', { level: 1, name });

afterEach(() => {
	vi.useRealTimers();
});

function fact(label: string): HTMLElement | null {
	return (
		screen.queryByText(label, { selector: 'dt *' })?.closest('div') ?? null
	);
}

function deadImport(): Job {
	return job({
		type: 'import.csv',
		status: 'DEAD_LETTERED',
		pipelineId: PIPELINE_ID,
		error: jobError('TERMINAL_FAILURE'),
	});
}

describe('JobDetailsPage: finding the job', () => {
	it.each([
		'not-a-uuid',
		'123',
		`${PIPELINE_ID}0`,
		'3f1e2d4c-5b6a-4798-8a9b-0c1d2e3f4a5g',
	])(
		'WHEN the id is not a UUID (%s) THEN the not-found copy shows and nothing is asked (X-VAL-03, JOB-14)',
		async (id) => {
			const asked: string[] = [];
			server.use(
				http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}/*`, ({ request }) => {
					asked.push(request.url);
					return ok(job());
				}),
			);

			renderPage(id);

			expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
			expect(
				screen.getByRole('heading', { level: 1, name: 'Job not found' }),
			).toBeInTheDocument();
			await settle();
			expect(asked).toStrictEqual([]);
			expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
		},
	);

	it('WHEN the job answers 404 JOB_NOT_FOUND THEN the not-found copy shows, with no Retry and no alert (JOB-14, X-STATE-01)', async () => {
		const id = fakeUuid();
		answerJob(id, () => fail(404, 'JOB_NOT_FOUND', 'Job not found'));

		renderPage(id);

		expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('WHEN a shown job is read again and answers 404 THEN the not-found copy replaces it (JOB-14)', async () => {
		const subject = job({ status: 'RUNNING' });
		let gone = false;
		answerJob(subject.id, () =>
			gone ? fail(404, 'JOB_NOT_FOUND', 'Job not found') : ok(subject),
		);
		const { store } = renderPage(subject.id);
		await title('Mock job');

		gone = true;
		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Job', id: subject.id }]),
			);
		});

		expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
		expect(
			screen.queryByRole('heading', { level: 1, name: 'Mock job' }),
		).toBeNull();
	});

	it('WHILE the job is on its way THEN "Loading job…" is announced (X-STATE-01)', async () => {
		const subject = job({ status: 'SUCCEEDED' });
		const held = deferred();
		answerJob(subject.id, async () => {
			await held.promise;
			return ok(subject);
		});
		const regions = watchLiveRegions();

		renderPage(subject.id);

		regions.expectReadOut(await screen.findByRole('status'), 'Loading job…');
		held.resolve();
		expect(await title('Mock job')).toBeInTheDocument();
		expect(screen.queryByText('Loading job…')).toBeNull();
	});

	it('WHEN the job fails with an unexpected error THEN the message, its reference and Retry show; Retry reads it again (X-STATE-01, X-STATE-02)', async () => {
		const subject = job({ status: 'SUCCEEDED' });
		let broken = true;
		const reads = answerJob(subject.id, () =>
			broken
				? fail(500, 'INTERNAL_ERROR', 'Internal error', {
						requestId: REQUEST_ID,
					})
				: ok(subject),
		);
		const { user } = renderPage(subject.id);

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Something went wrong. Please try again.');
		expect(alert).toHaveTextContent(`Reference: ${REQUEST_ID}`);

		broken = false;
		const before = reads.length;
		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		expect(await title('Mock job')).toBeInTheDocument();
		expect(reads.length).toBe(before + 1);
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('WHEN Retry is pressed in the error THEN the placeholders show while the job is read again (X-STATE-01)', async () => {
		const subject = job({ status: 'SUCCEEDED' });
		const held = deferred();
		let broken = true;
		answerJob(subject.id, async () => {
			if (broken) {
				return fail(500, 'INTERNAL_ERROR', 'Internal error', {
					requestId: REQUEST_ID,
				});
			}
			await held.promise;
			return ok(subject);
		});
		const { user } = renderPage(subject.id);
		const alert = await screen.findByRole('alert');

		broken = false;
		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		expect(await screen.findByText('Loading job…')).toBeInTheDocument();
		expect(screen.queryByRole('alert')).toBeNull();
		held.resolve();
		expect(await title('Mock job')).toBeInTheDocument();
	});

	it('WHEN Relay gives no answer at all THEN the network copy and Retry show, with no reference (X-STATE-01)', async () => {
		const id = fakeUuid();
		answerJob(id, () => HttpResponse.error());

		renderPage(id);

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(
			"Can't reach Relay. Check your connection.",
		);
		expect(alert).not.toHaveTextContent('Reference:');
		expect(
			within(alert).getByRole('button', { name: 'Retry' }),
		).toBeInTheDocument();
	});

	it('WHEN the job answers 429 with Retry-After THEN the wait counts down and Retry does nothing until it ends (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const id = fakeUuid();
		const reads = answerJob(id, () =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '20' },
			}),
		);
		renderPage(id);

		const alert = await screen.findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 20 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		const before = reads.length;
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(20_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(reads.length).toBe(before);
	});
});

describe('JobDetailsPage: what it shows', () => {
	it('WHEN a succeeded import of a pipeline opens THEN its status, attempts, times, Took, Reference, pipeline link, result, input and the error report show (JOB-01, JOB-04, JOB-13, JOB-17)', async () => {
		const subject = job({
			type: 'import.csv',
			status: 'SUCCEEDED',
			pipelineId: PIPELINE_ID,
		});
		answerJob(subject.id, subject);

		renderPage(subject.id);

		expect(await title('Import')).toBeInTheDocument();
		expect(screen.getByText('Done')).toBeInTheDocument();
		expect(fact('Attempts')).toHaveTextContent('1 of 5');
		expect(fact('Created')).toHaveTextContent(
			formatDateTime(FIXTURE_TIMES.created),
		);
		expect(fact('Latest start')).toHaveTextContent(
			formatDateTime(FIXTURE_TIMES.started),
		);
		expect(fact('Finished')).toHaveTextContent(
			formatDateTime(FIXTURE_TIMES.finished),
		);
		expect(fact('Took')).toHaveTextContent('3.5 s');
		expect(fact('Reference')).toHaveTextContent(subject.correlationId);
		expect(
			screen.getByRole('button', { name: 'Copy reference' }),
		).toBeInTheDocument();
		expect(
			within(fact('Pipeline') as HTMLElement).getByRole('link', {
				name: 'View pipeline',
			}),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(PIPELINE_ID));

		expect(
			screen.getByRole('heading', { level: 2, name: 'Result' }),
		).toBeInTheDocument();
		expect(fact('Rows read')).toHaveTextContent('120');
		expect(fact('Invalid rows')).toHaveTextContent('2');
		expect(
			screen.getByRole('heading', { level: 2, name: 'Input' }),
		).toBeInTheDocument();
		expect(fact('File key')).toHaveTextContent(
			(subject.payload as { key: string }).key,
		);
		expect(
			screen.getByRole('button', { name: 'Download error report' }),
		).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
		expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
	});

	it('WHEN the job is waiting and has not started THEN no start, finish or Took shows, and no Result section (JOB-04)', async () => {
		const subject = job({ status: 'QUEUED' });
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Mock job');
		expect(screen.getByText('Waiting')).toBeInTheDocument();
		expect(fact('Latest start')).toBeNull();
		expect(fact('Finished')).toBeNull();
		expect(fact('Took')).toBeNull();
		expect(fact('Pipeline')).toBeNull();
		expect(
			screen.queryByRole('heading', { level: 2, name: 'Result' }),
		).toBeNull();
	});

	it('WHEN the job is running THEN its progress shows in a Progress section, not in Details', async () => {
		const subject = job({ status: 'RUNNING' });
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Mock job');
		const progress = screen.getByRole('region', { name: 'Progress' });
		expect(
			within(progress).getByRole('progressbar', { name: 'Progress' }),
		).toBeInTheDocument();
		expect(fact('Progress')).toBeNull();
	});

	it("WHEN a job of a type that reports progress waits for its first report THEN the Progress section is already there, holding the bar row's place", async () => {
		const subject = job({ type: 'import.csv', status: 'QUEUED' });
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Import');
		const progress = screen.getByRole('region', { name: 'Progress' });
		expect(
			within(progress).getByText('Waiting for the first report…'),
		).toHaveClass('text-body-xs');
		expect(within(progress).queryByRole('progressbar')).toBeNull();
	});

	it('WHEN a job of a type that never reports progress waits THEN no Progress section shows', async () => {
		const subject = job({ type: 'CHARGE', status: 'QUEUED' });
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Charge');
		expect(screen.queryByRole('region', { name: 'Progress' })).toBeNull();
		expect(screen.queryByText('Waiting for the first report…')).toBeNull();
	});

	it('WHEN the first report comes over the socket THEN it fills the Progress section in place of the placeholder', async () => {
		const subject = job({ type: 'import.csv', status: 'QUEUED' });
		answerJob(subject.id, subject);

		const { store } = renderPage(subject.id);

		await title('Import');
		const progress = screen.getByRole('region', { name: 'Progress' });
		await act(async () => {
			store.dispatch(
				applyJobEvent(
					jobUpdatedEvent(subject, {
						status: 'RUNNING',
						progress: { processed: 500 },
						updatedAt: LATER,
					}),
				),
			);
			await settle();
		});

		expect(screen.getByRole('region', { name: 'Progress' })).toBe(progress);
		expect(within(progress).getByText('500 rows read')).toBeInTheDocument();
		expect(
			within(progress).queryByText('Waiting for the first report…'),
		).toBeNull();
	});

	it('WHEN a Mock job with progress 3 of 3 is Done THEN Details shows Progress 3 of 3, as its Result counts nothing', async () => {
		const subject = job({ status: 'SUCCEEDED' });
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Mock job');
		expect(fact('Progress')).toHaveTextContent('3 of 3');
		expect(screen.queryByRole('region', { name: 'Progress' })).toBeNull();
	});

	it("WHEN a Done job's Result counts its work THEN Details has no Progress line", async () => {
		const subject = job({ type: 'import.csv', status: 'SUCCEEDED' });
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Import');
		expect(fact('Rows read')).toHaveTextContent('120');
		expect(fact('Progress')).toBeNull();
	});

	it('WHEN a job failed part-way THEN Details says where it stopped', async () => {
		const subject = job({
			status: 'DEAD_LETTERED',
			progress: { processed: 4, total: 10 },
		});
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Mock job');
		expect(fact('Progress')).toHaveTextContent('Stopped at 4 of 10');
	});

	it('WHEN the job was cancelled part-way THEN where it stopped is a Details row, with no bar and no Progress section', async () => {
		const subject = job({
			status: 'CANCELLED',
			progress: { processed: 1, total: 3 },
		});
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Mock job');
		expect(fact('Progress')).toHaveTextContent('Stopped at 1 of 3');
		expect(screen.queryByRole('progressbar')).toBeNull();
		expect(screen.queryByRole('region', { name: 'Progress' })).toBeNull();
	});

	it('WHEN an attempt failed and a retry is coming THEN Retrying shows with "Attempt n failed: …" once (JOB-03)', async () => {
		const subject = job({
			status: 'QUEUED',
			attempts: 1,
			error: jobError('ATTEMPT_FAILED'),
		});
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Mock job');
		expect(screen.getByText('Retrying')).toBeInTheDocument();
		expect(screen.getAllByText('Attempt 1 failed: Timed out')).toHaveLength(1);
	});

	it('WHEN the job used no AI THEN no AI cost and no tokens show (JOB-05)', async () => {
		const subject = job({ status: 'SUCCEEDED' });
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('Mock job');
		expect(fact('AI cost (estimate)')).toBeNull();
		expect(fact('AI tokens')).toBeNull();
	});

	it('WHEN an AI batch reports a cost THEN it shows as an estimate with its tokens and no model name (JOB-05, M10)', async () => {
		const subject = job({ type: 'ai.enrich', status: 'SUCCEEDED' });
		answerJob(subject.id, subject);

		renderPage(subject.id);

		await title('AI enrichment');
		expect(fact('AI cost (estimate)')).toHaveTextContent('$0.0012');
		expect(fact('AI tokens')).toHaveTextContent('1,840 in, 420 out');
		expect(screen.queryByText(/claude|sonnet|haiku|opus/i)).toBeNull();
	});
});

describe('JobDetailsPage: actions', () => {
	it.each([
		[
			'a running import of a pipeline',
			false,
			'import.csv',
			'RUNNING',
			PIPELINE_ID,
		],
		[
			'a waiting import of a pipeline',
			false,
			'import.csv',
			'QUEUED',
			PIPELINE_ID,
		],
		['a running import alone', true, 'import.csv', 'RUNNING', null],
		[
			'a running image batch of a pipeline',
			true,
			'image.process',
			'RUNNING',
			PIPELINE_ID,
		],
		['a running mock job', true, 'MOCK', 'RUNNING', null],
	] as const)(
		'WHEN the job is %s THEN Cancel shows: %s (U13, JOB-06)',
		async (_name, offersCancel, type, status, pipelineId) => {
			const subject = job({ type, status, pipelineId });
			answerJob(subject.id, subject);

			renderPage(subject.id);

			await screen.findByRole('heading', { level: 1 });
			expect(screen.queryByRole('button', { name: 'Cancel' }) !== null).toBe(
				offersCancel,
			);
		},
	);

	it('WHEN a failed import belongs to a FAILED pipeline THEN Retry waits for the pipeline, then both actions warn and point to a new import (JOB-19)', async () => {
		const subject = deadImport();
		answerJob(subject.id, subject);
		const held = deferred();
		const pipelineReads = answerPipeline(async () => {
			await held.promise;
			return ok(pipeline({ id: PIPELINE_ID, status: 'FAILED' }));
		});
		const retried = answerRetry(subject);
		const { user } = renderPage(subject.id);

		await title('Import');
		expect(screen.getByText("Can't be fixed by retrying")).toBeInTheDocument();
		await waitFor(() => expect(pipelineReads.length).toBeGreaterThan(0));
		expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
		expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();

		held.resolve();

		for (const action of ['Retry', 'Start over'] as const) {
			await user.click(await screen.findByRole('button', { name: action }));
			const dialog = await screen.findByRole('dialog');
			expect(dialog).toHaveTextContent(FAILED_PIPELINE_WARNING);
			expect(
				within(dialog).getByRole('link', { name: 'Start a new import' }),
			).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
			await user.click(within(dialog).getByRole('button', { name: 'Back' }));
			await waitFor(() =>
				expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
			);
		}
		expect(retried).toHaveLength(0);

		await user.click(screen.getByRole('button', { name: 'Retry' }));
		await user.click(
			within(await screen.findByRole('dialog')).getByRole('button', {
				name: 'Retry anyway',
			}),
		);

		await waitFor(() => expect(retried).toStrictEqual(['']));
		await waitFor(() =>
			expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull(),
		);
		expect(await screen.findByText('Waiting')).toBeInTheDocument();
	});

	it('WHEN a failed import belongs to a pipeline that finished with errors THEN Retry sends at once, with no warning (JOB-19)', async () => {
		const subject = deadImport();
		answerJob(subject.id, subject);
		answerPipeline(
			pipeline({ id: PIPELINE_ID, status: 'COMPLETED_WITH_ERRORS' }),
		);
		const retried = answerRetry(subject);
		const { user } = renderPage(subject.id);

		await user.click(await screen.findByRole('button', { name: 'Retry' }));

		await waitFor(() => expect(retried).toStrictEqual(['']));
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it.each([
		[
			'is still running',
			() => ok(pipeline({ id: PIPELINE_ID, status: 'RUNNING' })),
		],
		["can't be read", () => fail(500, 'INTERNAL_ERROR', 'Internal error')],
	])(
		'WHEN the pipeline of a failed import %s THEN Retry warns that it may have failed (JOB-19)',
		async (_name, answer) => {
			const subject = deadImport();
			answerJob(subject.id, subject);
			answerPipeline(answer);
			const retried = answerRetry(subject);
			const { user } = renderPage(subject.id);

			await user.click(await screen.findByRole('button', { name: 'Retry' }));

			expect(await screen.findByRole('dialog')).toHaveTextContent(
				MAYBE_FAILED_PIPELINE_WARNING,
			);
			expect(retried).toHaveLength(0);
		},
	);

	it('WHEN a failed batch belongs to a pipeline THEN its pipeline is not asked and Retry shows at once (JOB-19)', async () => {
		const subject = job({
			type: 'ai.enrich',
			status: 'DEAD_LETTERED',
			pipelineId: PIPELINE_ID,
		});
		answerJob(subject.id, subject);

		renderPage(subject.id);

		expect(
			await screen.findByRole('button', { name: 'Retry' }),
		).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
	});
});

describe('JobDetailsPage: live updates', () => {
	it('WHEN the socket moves the job on THEN only its status change is announced, politely: not the status it opened with, not a progress tick (X-A11Y-01)', async () => {
		const running = job({ status: 'RUNNING' });
		answerJob(running.id, running);
		const { store } = renderPage(running.id);
		await title('Mock job');
		const [announcement] = screen.getAllByText(
			(_, element) =>
				element?.getAttribute('role') === 'status' &&
				element.closest('header') !== null,
		);
		expect(announcement).toBeEmptyDOMElement();

		await act(async () => {
			store.dispatch(
				applyJobEvent(
					jobUpdatedEvent(running, {
						progress: { processed: 2, total: 3, message: 'Step 2' },
						updatedAt: '2026-12-01T09:00:03.000Z',
					}),
				),
			);
			await settle();
		});
		expect(screen.getByText('2 of 3')).toBeInTheDocument();
		expect(announcement).toBeEmptyDOMElement();

		await act(async () => {
			store.dispatch(
				applyJobEvent(
					jobUpdatedEvent(running, {
						status: 'SUCCEEDED',
						progress: { processed: 3, total: 3 },
						updatedAt: LATER,
					}),
				),
			);
			await settle();
		});
		expect(announcement).toHaveTextContent('Job status: Done');
	});

	it('WHEN a job.updated event patches the job THEN the page shows it without a request; WHEN it turns final THEN one read brings Took (JOB-15)', async () => {
		const running = job({ status: 'RUNNING' });
		let answer: Job = running;
		const reads = answerJob(running.id, () => ok(answer));
		const { store } = renderPage(running.id);
		await title('Mock job');
		expect(screen.getByText('1 of 3')).toBeInTheDocument();
		const firstReads = reads.length;

		await act(async () => {
			store.dispatch(
				applyJobEvent(
					jobUpdatedEvent(running, {
						progress: { processed: 2, total: 3, message: 'Step 2' },
						updatedAt: '2026-12-01T09:00:03.000Z',
					}),
				),
			);
			await settle();
		});

		expect(screen.getByText('2 of 3')).toBeInTheDocument();
		expect(screen.getByText('Step 2')).toBeInTheDocument();
		expect(reads).toHaveLength(firstReads);

		const done = {
			...running,
			status: 'SUCCEEDED',
			progress: { processed: 3, total: 3 },
			result: { sleptMs: 30 },
			finishedAt: FIXTURE_TIMES.finished,
			updatedAt: LATER,
		} as Job;
		answer = done;
		let tags: InvalidationTag[] = [];
		await act(async () => {
			tags = store.dispatch(applyJobEvent(jobUpdatedEvent(done)));
			await settle();
		});
		expect(screen.getByText('Done')).toBeInTheDocument();
		expect(tags).toContainEqual({ type: 'Job', id: running.id });

		act(() => {
			store.dispatch(api.util.invalidateTags(tags));
		});

		await waitFor(() => expect(fact('Took')).toHaveTextContent('3.5 s'));
		expect(reads).toHaveLength(firstReads + 1);
	});

	it('WHEN the job starts live THEN one read brings Latest start, and its progress reports read nothing (JOB-15)', async () => {
		const queued = job({ status: 'QUEUED' });
		const running = {
			...queued,
			status: 'RUNNING',
			attempts: 1,
			progress: { processed: 1, total: 3 },
			startedAt: FIXTURE_TIMES.started,
			updatedAt: FIXTURE_TIMES.progressed,
		} as Job;
		let answer: Job = queued;
		const reads = answerJob(queued.id, () => ok(answer));
		const { store } = renderPage(queued.id);
		await title('Mock job');
		const readsAtOpen = reads.length;

		const live = async (event: JobUpdatedEvent) => {
			let tags: InvalidationTag[] = [];
			await act(async () => {
				tags = store.dispatch(applyJobEvent(event));
				await settle();
			});
			act(() => {
				store.dispatch(api.util.invalidateTags(tags));
			});
			await act(settle);
		};

		answer = running;
		await live(jobUpdatedEvent(running));
		expect(screen.getByText('Running')).toBeInTheDocument();
		await waitFor(() =>
			expect(fact('Latest start')).toHaveTextContent(
				formatDateTime(FIXTURE_TIMES.started),
			),
		);
		expect(reads).toHaveLength(readsAtOpen + 1);

		await live(
			jobUpdatedEvent(running, {
				progress: { processed: 2, total: 3 },
				updatedAt: '2026-12-01T09:00:03.000Z',
			}),
		);
		expect(screen.getByText('2 of 3')).toBeInTheDocument();
		expect(reads).toHaveLength(readsAtOpen + 1);
	});
});

describe('JobDetailsPage: opened after a submit', () => {
	it('WHEN the import failed before its submit answer was handled THEN the page shows it failed at once, with no Cancel, and one read brings its times', async () => {
		const store = makeStore();
		const answer = submittedJob({ type: 'import.csv' });
		const { replayed: _replayed, ...queued } = answer;
		const dead = {
			...queued,
			status: 'DEAD_LETTERED',
			attempts: 1,
			error: jobError('TERMINAL_FAILURE'),
			startedAt: FIXTURE_TIMES.started,
			finishedAt: FIXTURE_TIMES.finished,
			updatedAt: FIXTURE_TIMES.finished,
		} as Job;
		const submit = deferred();
		const submits: string[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, async () => {
				submits.push(answer.id);
				await submit.promise;
				return ok(answer, { status: 202 });
			}),
		);
		const read = deferred();
		const reads = answerJob(answer.id, async () => {
			await read.promise;
			return ok(dead);
		});

		const submitted = store.dispatch(
			jobApi.endpoints.submitJob.initiate({
				idempotencyKey: fakeUuid(),
				type: 'import.csv',
				payload: queued.payload,
			}),
		);
		await waitFor(() => expect(submits).toHaveLength(1));
		store.dispatch(applyJobEvent(jobUpdatedEvent(dead)));
		submit.resolve();
		await act(async () => {
			await submitted;
			await settle();
		});
		renderPage(answer.id, store);

		expect(await screen.findByText('Failed')).toBeInTheDocument();
		expect(screen.queryByText('Waiting')).toBeNull();
		expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
		expect(fact('Took')).toBeNull();

		read.resolve();
		await waitFor(() => expect(fact('Took')).toHaveTextContent('3.5 s'));
		expect(reads).toHaveLength(1);
	});
});
