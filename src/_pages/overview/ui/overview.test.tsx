import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEAD_LETTERS_TAG, type Job } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { deferred, settle, waitForCountdown } from '@/__tests__/async';
import {
	billing,
	BILLING_STATES,
	job,
	pipeline,
	PRO_LIMITS,
} from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { OverviewPage } from './overview';

type Answer = () => Response | Promise<Response>;

type Backend = {
	imports?: Answer[];
	activity?: Answer[];
	running?: Answer[];
	failed?: Answer[];
	run?: Pipeline;
};

const BILLING_URL = `${apiUrl}${API_ROUTES.BILLING.GET}`;
const IMPORTS_REQUEST = `${apiUrl}${API_ROUTES.JOBS.LIST}?type=import.csv&limit=5`;
const ACTIVITY_REQUEST = `${apiUrl}${API_ROUTES.JOBS.LIST}?limit=20`;
const RUNNING_REQUEST = `${apiUrl}${API_ROUTES.JOBS.LIST}?status=RUNNING&limit=100`;
const PIPELINE_REQUEST = (id: string) =>
	`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(id)}`;
const FAILED_REQUEST = `${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}?limit=100`;
const LIST_REQUESTS = [
	IMPORTS_REQUEST,
	ACTIVITY_REQUEST,
	RUNNING_REQUEST,
	FAILED_REQUEST,
];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ago = (ms: number): string => new Date(Date.now() - ms).toISOString();

const sorted = (requests: string[]): string[] => [...requests].sort();

const empty: Answer = () => ok(page([]));

const serverError: Answer = () =>
	fail(500, 'INTERNAL_ERROR', 'Internal server error');

const rateLimited =
	(retryAfter: number): Answer =>
	() =>
		fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
			headers: { 'Retry-After': String(retryAfter) },
		});

afterEach(() => {
	vi.useRealTimers();
});

// Kept apart from serve()'s requests, so the job lists' request log stays theirs.
function serveBilling(answers: Answer[]): { reads: () => number } {
	let reads = 0;
	server.use(
		http.get(BILLING_URL, () => {
			reads += 1;
			return answers[Math.min(reads, answers.length) - 1]();
		}),
	);
	return { reads: () => reads };
}

function serve({
	imports = [empty],
	activity = [empty],
	running = [empty],
	failed = [empty],
	run,
}: Backend = {}): string[] {
	serveBilling([() => ok(BILLING_STATES.freeNeverSubscribed)]);
	const requests: string[] = [];
	const answer = (request: Request, answers: Answer[]) => {
		requests.push(request.url);
		const count = requests.filter((seen) => seen === request.url).length;
		return answers[Math.min(count, answers.length) - 1]();
	};

	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const search = new URL(request.url).searchParams;
			if (search.get('type') === 'import.csv') return answer(request, imports);
			if (search.get('status') === 'RUNNING') return answer(request, running);
			return answer(request, activity);
		}),
		http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, ({ request }) =>
			answer(request, failed),
		),
	);
	if (run) {
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(run.id)}`,
				({ request }) => answer(request, [() => ok(run)]),
			),
		);
	}
	return requests;
}

function importOf(run: Pipeline): Job {
	return job({
		id: run.importJobId,
		type: 'import.csv',
		status: 'SUCCEEDED',
		pipelineId: run.id,
	});
}

function finishedRun(age = 10 * MINUTE): Pipeline {
	return pipeline({
		status: 'COMPLETED',
		createdAt: ago(age + MINUTE),
		finishedAt: ago(age),
	});
}

function busyAccount(): { backend: Backend; run: Pipeline } {
	const run = finishedRun();
	return {
		run,
		backend: {
			imports: [() => ok(page([importOf(run)]))],
			run,
			activity: [() => ok(page([job()]))],
			running: [() => ok(page([job({ status: 'RUNNING' })]))],
			failed: [() => ok(page(deadLetters(2)))],
		},
	};
}

const deadLetters = (count: number): Job[] =>
	Array.from({ length: count }, () => job({ status: 'DEAD_LETTERED' }));

const runningJobs = (count: number): Job[] =>
	Array.from({ length: count }, () => job({ status: 'RUNNING' }));

const heldUntil =
	(release: Promise<void>, answer: Answer): Answer =>
	async () => {
		await release;
		return answer();
	};

const FAILED_NOTE = 'They won’t run again until you retry them.';

const region = (name: string) => screen.getByRole('region', { name });

const figure = (label: string) =>
	within(region('At a glance')).getByRole('link', {
		name: new RegExp(`^${label}`),
	});

function renderPage(options: { reactStrictMode?: boolean } = {}) {
	const user = userEvent.setup();
	const view = renderWithProviders(<OverviewPage />, {
		preloadedState: signedInState(),
		...options,
	});
	return { ...view, user };
}

async function findEverySectionLoaded(): Promise<void> {
	expect(
		await within(region('Latest pipeline')).findByRole('list', {
			name: 'Pipeline stages',
		}),
	).toBeVisible();
	await waitFor(() => expect(figure('Failed jobs')).toHaveTextContent('2'));
	await waitFor(() =>
		expect(figure('Jobs running now')).toHaveTextContent('1'),
	);
	expect(
		await within(region('Recent activity')).findByRole('table', {
			name: 'Jobs',
		}),
	).toBeVisible();
}

describe('OverviewPage · latest pipeline', () => {
	it('WHEN the newest import has a pipeline that finished minutes ago THEN the section draws its relay track with its status, start and counts, and links to it (OVER-01)', async () => {
		const run = finishedRun();
		serve({ imports: [() => ok(page([importOf(run)]))], run });

		renderPage();

		const section = region('Latest pipeline');
		expect(
			await within(section).findByRole('list', { name: 'Pipeline stages' }),
		).toBeVisible();
		expect(
			within(section).getByRole('heading', { name: 'Latest pipeline' })
				.nextElementSibling,
		).toHaveTextContent('Completed');
		expect(section).toHaveTextContent('Started 11 minutes ago');
		expect(
			within(section).getByText('Products imported').closest('div'),
		).toHaveTextContent('Products imported118');
		expect(
			within(section).getByText('Invalid rows').closest('div'),
		).toHaveTextContent('Invalid rows2');
		expect(
			within(section).getByRole('link', { name: 'View pipeline' }),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(run.id));
	});

	it('WHEN the pipeline is running THEN its track shows however long ago it started, with no counts yet (OVER-01)', async () => {
		const run = pipeline({ createdAt: ago(30 * DAY) });
		serve({ imports: [() => ok(page([importOf(run)]))], run });

		renderPage();

		const section = region('Latest pipeline');
		expect(
			await within(section).findByRole('list', { name: 'Pipeline stages' }),
		).toBeVisible();
		expect(
			within(section).getByRole('heading', { name: 'Latest pipeline' })
				.nextElementSibling,
		).toHaveTextContent('Running');
		expect(
			within(section).queryByText('Products imported'),
		).not.toBeInTheDocument();
	});

	it('WHEN the latest pipeline finished more than a week ago THEN the section invites a new import and still links to that pipeline', async () => {
		const run = finishedRun(12 * DAY);
		serve({ imports: [() => ok(page([importOf(run)]))], run });

		renderPage();

		const section = region('Latest pipeline');
		expect(
			await within(section).findByText(
				/^No pipeline is running\. The last one finished/,
			),
		).toBeVisible();
		expect(section).toHaveTextContent('finished 2 weeks ago.');
		expect(
			within(section).queryByRole('list', { name: 'Pipeline stages' }),
		).not.toBeInTheDocument();
		expect(
			within(section).getByRole('link', { name: 'View pipeline' }),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(run.id));
		expect(
			within(section).getByRole('link', { name: 'Start an import' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
	});

	it('WHEN jobs outside any pipeline run while the last pipeline finished over a week ago THEN the section says no pipeline runs, not that nothing does', async () => {
		const run = finishedRun(12 * DAY);
		serve({
			imports: [() => ok(page([importOf(run)]))],
			run,
			running: [() => ok(page(runningJobs(1)))],
		});

		renderPage();

		expect(
			await within(region('Latest pipeline')).findByText(
				/^No pipeline is running\./,
			),
		).toBeVisible();
		await waitFor(() =>
			expect(figure('Jobs running now')).toHaveAccessibleName(
				/^Jobs running now\s*1$/,
			),
		);
		expect(screen.queryByText(/Nothing is running/)).not.toBeInTheDocument();
	});

	it.each([
		['has succeeded', 'SUCCEEDED', 10],
		['is still running', 'RUNNING', 6],
	] as const)(
		'WHEN the pipeline is on its way and its import %s THEN the placeholder holds its status, its track and, only when counts can come, the four counts',
		async (_case, status, blocks) => {
			const run = pipeline();
			const held = deferred();
			serve({
				imports: [() => ok(page([{ ...importOf(run), status }]))],
			});
			let asked = false;
			server.use(
				http.get(PIPELINE_REQUEST(run.id), async () => {
					asked = true;
					await held.promise;
					return ok(run);
				}),
			);

			renderPage();

			await waitFor(() => expect(asked).toBe(true));
			expect(
				region('Latest pipeline').querySelectorAll('[data-slot="skeleton"]'),
			).toHaveLength(blocks);
			held.resolve();
			expect(
				await within(region('Latest pipeline')).findByRole('list', {
					name: 'Pipeline stages',
				}),
			).toBeVisible();
		},
	);

	it('WHEN no recent import has a pipeline THEN the section prompts to start an import and no pipeline is asked for (OVER-07)', async () => {
		const requests = serve({
			imports: [
				() => ok(page([job({ type: 'import.csv', status: 'SUCCEEDED' })])),
			],
		});

		renderPage();

		const section = region('Latest pipeline');
		expect(
			await within(section).findByText(/^No pipeline yet\./),
		).toBeVisible();
		expect(
			within(section).getByRole('link', { name: 'Start an import' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		expect(
			within(section).queryByRole('link', { name: 'View pipeline' }),
		).not.toBeInTheDocument();
		await waitFor(() =>
			expect(sorted(requests)).toStrictEqual(sorted(LIST_REQUESTS)),
		);
	});

	it('WHEN the lookup fails THEN its section shows the error with Retry while the figures and the activity still show', async () => {
		const { backend } = busyAccount();
		serve({ ...backend, imports: [serverError] });

		renderPage();

		const section = region('Latest pipeline');
		expect(await within(section).findByRole('alert')).toBeVisible();
		expect(
			within(section).getByRole('button', { name: 'Retry' }),
		).toBeVisible();
		expect(
			within(section).queryByText(/No pipeline yet/),
		).not.toBeInTheDocument();
		await waitFor(() => expect(figure('Failed jobs')).toHaveTextContent('2'));
		expect(
			await within(region('Recent activity')).findByRole('table', {
				name: 'Jobs',
			}),
		).toBeVisible();
		expect(screen.getAllByRole('alert')).toHaveLength(1);
	});

	it('WHEN the lookup answers 429 with Retry-After THEN its section counts the wait down with Retry disabled (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const { backend } = busyAccount();
		serve({ ...backend, imports: [rateLimited(10)] });
		renderPage();

		const alert = await within(region('Latest pipeline')).findByRole('alert');
		expect(alert).toHaveTextContent('Too many requests — try again in 10 s.');
		expect(
			within(alert).getByRole('button', { name: 'Retry' }),
		).toHaveAttribute('aria-disabled', 'true');
	});
});

describe('OverviewPage · figures', () => {
	it('WHEN the page opens THEN the strip shows the products and AI products against the plan, the running and the failed jobs, each leading to its page (OVER-03, OVER-04)', async () => {
		const { backend } = busyAccount();
		serve({
			...backend,
			running: [
				() =>
					ok(page([job({ status: 'RUNNING' }), job({ status: 'RUNNING' })])),
			],
		});

		renderPage();

		await waitFor(() =>
			expect(figure('Products in the store')).toHaveTextContent('312of 500'),
		);
		expect(figure('Products in the store')).toHaveTextContent('Free plan');
		expect(figure('Products in the store')).toHaveAttribute(
			'href',
			ROUTING_PATH.PRODUCTS,
		);
		expect(figure('AI products this month')).toHaveTextContent('12of 100');
		expect(figure('AI products this month')).toHaveTextContent(
			'Resets on January 1, 2027',
		);
		expect(figure('AI products this month')).toHaveAttribute(
			'href',
			ROUTING_PATH.SETTINGS.BILLING,
		);
		await waitFor(() =>
			expect(figure('Jobs running now')).toHaveTextContent('2'),
		);
		expect(figure('Jobs running now')).toHaveAttribute(
			'href',
			`${ROUTING_PATH.JOBS}?status=RUNNING`,
		);
		await waitFor(() => expect(figure('Failed jobs')).toHaveTextContent('2'));
		expect(figure('Failed jobs')).toHaveAttribute(
			'href',
			ROUTING_PATH.FAILED_JOBS,
		);
	});

	it('WHEN the page opens THEN its header leads to New import (OVER-04)', () => {
		serve();

		renderPage();

		expect(screen.getByRole('link', { name: 'New import' })).toHaveAttribute(
			'href',
			ROUTING_PATH.IMPORTS.NEW,
		);
	});

	it('WHEN the dead letters answer a next cursor THEN the figure reads 100+ and says they won’t run again until retried (OVER-03)', async () => {
		const requests = serve({
			failed: [() => ok(page(deadLetters(100), 'next-page'))],
		});

		renderPage();

		await waitFor(() =>
			expect(figure('Failed jobs')).toHaveAccessibleName(
				`Failed jobs 100+ ${FAILED_NOTE}`,
			),
		);
		expect(figure('Failed jobs')).toHaveAttribute(
			'href',
			ROUTING_PATH.FAILED_JOBS,
		);
		expect(requests.filter((seen) => seen === FAILED_REQUEST)).toHaveLength(1);
	});

	it('WHEN exactly 100 dead letters come with no next cursor THEN the failed figure reads 100, not 100+ (OVER-03)', async () => {
		serve({ failed: [() => ok(page(deadLetters(100), null))] });

		renderPage();

		await waitFor(() =>
			expect(figure('Failed jobs')).toHaveAccessibleName(
				`Failed jobs 100 ${FAILED_NOTE}`,
			),
		);
	});

	it('WHEN one job failed for good THEN its figure says so in the singular', async () => {
		serve({ failed: [() => ok(page(deadLetters(1)))] });

		renderPage();

		await waitFor(() =>
			expect(figure('Failed jobs')).toHaveAccessibleName(
				'Failed jobs 1 It won’t run again until you retry it.',
			),
		);
	});

	it('WHEN the failed count is on its way THEN its figure already holds the room of its longest note, and the note then shows there with nothing added above the figures', async () => {
		const held = deferred();
		serve({
			failed: [heldUntil(held.promise, () => ok(page(deadLetters(2))))],
		});

		renderPage();

		const [room] = within(figure('Failed jobs')).getAllByText(FAILED_NOTE);
		expect(room).toHaveAttribute('aria-hidden', 'true');
		expect(room).toHaveClass('invisible');
		const above = region('At a glance').previousElementSibling;

		held.resolve();

		await waitFor(() =>
			expect(figure('Failed jobs')).toHaveAccessibleName(
				`Failed jobs 2 ${FAILED_NOTE}`,
			),
		);
		expect(within(figure('Failed jobs')).getAllByText(FAILED_NOTE)[0]).toBe(
			room,
		);
		expect(region('At a glance').previousElementSibling).toBe(above);
		expect(screen.queryByText(/failed jobs? won’t run again/)).toBeNull();
	});

	it('WHEN the account is brand new THEN every count reads 0, Failed jobs has nothing to retry, and the sections show their empty states (OVER-05, OVER-07)', async () => {
		serve();

		renderPage();

		expect(
			await within(region('Latest pipeline')).findByText(/^No pipeline yet\./),
		).toBeVisible();
		expect(
			await within(region('Recent activity')).findByText('No jobs yet'),
		).toBeVisible();
		await waitFor(() =>
			expect(figure('Failed jobs')).toHaveAccessibleName(
				'Failed jobs 0 Nothing to retry.',
			),
		);
		expect(figure('Jobs running now')).toHaveAccessibleName(
			'Jobs running now 0',
		);
	});

	it('WHEN the answers are pending THEN the strip, the pipeline and the activity each read out their own loading status', async () => {
		let release!: () => void;
		const pending = new Promise<void>((resolve) => {
			release = resolve;
		});
		const later: Answer = async () => {
			await pending;
			return ok(page([]));
		};
		serve({
			imports: [later],
			activity: [later],
			running: [later],
			failed: [later],
		});
		const regions = watchLiveRegions();

		renderPage();

		regions.expectReadOut(
			within(region('At a glance')).getByRole('status'),
			'Loading figures…',
		);
		regions.expectReadOut(
			within(region('Latest pipeline')).getByRole('status'),
			'Loading the latest pipeline…',
		);
		regions.expectReadOut(
			within(region('Recent activity')).getByText('Loading jobs…'),
			'Loading jobs…',
		);

		release();
		expect(
			await within(region('Recent activity')).findByText('No jobs yet'),
		).toBeVisible();
	});

	it('WHEN the failed count fails THEN its figure reads not available, the strip says why, and Retry brings the count back', async () => {
		const { backend } = busyAccount();
		serve({
			...backend,
			failed: [serverError, () => ok(page(deadLetters(3)))],
		});
		const { user } = renderPage();

		const strip = region('At a glance');
		const alert = await within(strip).findByRole('alert');
		expect(alert).toHaveTextContent('Couldn’t load every figure.');
		expect(figure('Failed jobs')).toHaveTextContent('Not available');
		expect(
			await within(region('Latest pipeline')).findByRole('list', {
				name: 'Pipeline stages',
			}),
		).toBeVisible();
		expect(screen.getAllByRole('alert')).toHaveLength(1);

		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		await waitFor(() => expect(figure('Failed jobs')).toHaveTextContent('3'));
		expect(within(strip).queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN the failed count answers 429 with Retry-After THEN the strip counts the wait down with Retry disabled until it ends (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const { backend } = busyAccount();
		serve({ ...backend, failed: [rateLimited(30)] });
		renderPage();

		const alert = await within(region('At a glance')).findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(30_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
	});
});

describe('OverviewPage · figures after a failed refresh', () => {
	const invalidateJobLists = (store: {
		dispatch: (action: unknown) => unknown;
	}) =>
		act(() => {
			store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));
		});

	it.each([0, 1])(
		'WHEN Jobs running now showed %d and its refresh fails THEN it keeps that count, with no error',
		async (count) => {
			const requests = serve({
				running: [() => ok(page(runningJobs(count))), serverError],
			});
			const { store } = renderPage();
			const shown = `Jobs running now ${count}`;
			await waitFor(() =>
				expect(figure('Jobs running now')).toHaveAccessibleName(shown),
			);

			invalidateJobLists(store);

			await waitFor(() =>
				expect(
					requests.filter((seen) => seen === RUNNING_REQUEST),
				).toHaveLength(2),
			);
			await act(settle);
			expect(figure('Jobs running now')).toHaveAccessibleName(shown);
			expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		},
	);

	it('WHEN a figure that never loaded is asked again and fails again THEN its error stays mounted throughout, not announced anew', async () => {
		const held = deferred();
		const requests = serve({
			running: [serverError, heldUntil(held.promise, serverError)],
		});
		const { store } = renderPage();
		const alert = await within(region('At a glance')).findByRole('alert');

		invalidateJobLists(store);

		await waitFor(() =>
			expect(requests.filter((seen) => seen === RUNNING_REQUEST)).toHaveLength(
				2,
			),
		);
		expect(within(region('At a glance')).getByRole('alert')).toBe(alert);
		expect(figure('Jobs running now')).toHaveTextContent('Not available');

		held.resolve();
		await act(settle);
		expect(within(region('At a glance')).getByRole('alert')).toBe(alert);
		expect(figure('Jobs running now')).toHaveTextContent('Not available');
	});
});

describe('OverviewPage · plan figures', () => {
	it('WHEN the account is on Pro THEN the figures meter against Pro’s limits and name the plan', async () => {
		serve();
		serveBilling([
			() =>
				ok(
					billing({
						...BILLING_STATES.proRenewing,
						usage: { ...BILLING_STATES.proRenewing.usage, aiProducts: 1234 },
					}),
				),
		]);

		renderPage();

		const limit = PRO_LIMITS.aiProductsPerMonth.toLocaleString('en-US');
		await waitFor(() =>
			expect(figure('AI products this month')).toHaveTextContent(
				`1,234of ${limit}`,
			),
		);
		expect(figure('Products in the store')).toHaveTextContent('Pro plan');
	});

	it('WHEN GET /billing is still on its way THEN its two figures wait on placeholders, the reset date’s two lines tall on a phone, while the others show', async () => {
		const pending = deferredAnswer();
		serve();
		serveBilling([pending.answer]);

		renderPage();

		await waitFor(() =>
			expect(figure('Failed jobs')).toHaveAccessibleName(
				'Failed jobs 0 Nothing to retry.',
			),
		);
		expect(figure('Products in the store')).toHaveTextContent(
			/^Products in the store$/,
		);
		expect(figure('AI products this month')).toHaveTextContent(
			/^AI products this month$/,
		);
		const notePlaceholder = (label: string) =>
			[...figure(label).querySelectorAll('[data-slot="skeleton"]')].at(-1);
		expect(notePlaceholder('Products in the store')).toHaveClass('h-4.5');
		expect(notePlaceholder('AI products this month')).toHaveClass(
			'h-9',
			'sm:h-4.5',
		);

		pending.release();
		await waitFor(() =>
			expect(figure('AI products this month')).toHaveTextContent('12of 100'),
		);
	});

	it('WHEN GET /billing fails THEN its two figures read not available, the strip says why, and Retry brings them back', async () => {
		const { backend } = busyAccount();
		serve(backend);
		const billingReads = serveBilling([
			serverError,
			() => ok(BILLING_STATES.freeNeverSubscribed),
		]);
		const { user } = renderPage();

		const alert = await within(region('At a glance')).findByRole('alert');
		expect(figure('Products in the store')).toHaveTextContent('Not available');
		expect(figure('AI products this month')).toHaveTextContent('Not available');

		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		await waitFor(() =>
			expect(figure('AI products this month')).toHaveTextContent('12of 100'),
		);
		expect(billingReads.reads()).toBe(2);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN a refresh of billing fails THEN the figures keep what they showed, with no error', async () => {
		serve();
		const billingReads = serveBilling([
			() => ok(BILLING_STATES.freeNeverSubscribed),
			serverError,
		]);
		const { store } = renderPage();
		await waitFor(() =>
			expect(figure('AI products this month')).toHaveTextContent('12of 100'),
		);

		act(() => {
			store.dispatch(api.util.invalidateTags(['Billing']));
		});
		await waitFor(() => expect(billingReads.reads()).toBe(2));
		await act(settle);

		expect(figure('AI products this month')).toHaveTextContent('12of 100');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN billing is invalidated, as an AI batch’s event or a socket connect does THEN the figure shows the usage GET /billing now reports', async () => {
		serve();
		const billingReads = serveBilling([
			() => ok(BILLING_STATES.freeNeverSubscribed),
			() =>
				ok(
					billing({
						usage: {
							...BILLING_STATES.freeNeverSubscribed.usage,
							aiProducts: 62,
						},
					}),
				),
		]);
		const { store } = renderPage();
		await waitFor(() =>
			expect(figure('AI products this month')).toHaveTextContent('12of 100'),
		);

		act(() => {
			store.dispatch(api.util.invalidateTags(['Billing']));
		});

		await waitFor(() =>
			expect(figure('AI products this month')).toHaveTextContent('62of 100'),
		);
		expect(billingReads.reads()).toBe(2);
	});
});

describe('OverviewPage · requests', () => {
	it('WHEN the page opens THEN recent activity asks for limit=20 and lists the jobs without Load more, linking to Jobs (OVER-02)', async () => {
		const requests = serve({
			activity: [() => ok(page([job(), job({ type: 'CHARGE' })], 'next-page'))],
		});

		renderPage();

		const card = region('Recent activity');
		const table = await within(card).findByRole('table', { name: 'Jobs' });
		expect(within(table).getAllByRole('row')).toHaveLength(3);
		await waitFor(() =>
			expect(sorted(requests)).toStrictEqual(sorted(LIST_REQUESTS)),
		);
		expect(
			within(card).queryByRole('button', { name: /load more/i }),
		).not.toBeInTheDocument();
		expect(
			within(card).getByRole('link', { name: 'View all jobs' }),
		).toHaveAttribute('href', ROUTING_PATH.JOBS);
	});

	it('WHEN the page mounts THEN it sends each request once', async () => {
		const { backend, run } = busyAccount();
		const requests = serve(backend);
		const billingReads = serveBilling([
			() => ok(BILLING_STATES.freeNeverSubscribed),
		]);

		renderPage({ reactStrictMode: true });

		await findEverySectionLoaded();
		await waitFor(() =>
			expect(figure('AI products this month')).toHaveTextContent('12of 100'),
		);
		expect(sorted(requests)).toStrictEqual(
			sorted([
				...LIST_REQUESTS,
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(run.id)}`,
			]),
		);
		expect(billingReads.reads()).toBe(1);
	});

	it('WHEN the job and pipeline caches are invalidated, as a socket connect does THEN every list and the pipeline refetch once (OVER-06)', async () => {
		const { backend } = busyAccount();
		const requests = serve(backend);
		const { store } = renderPage();
		await findEverySectionLoaded();
		expect(requests).toHaveLength(5);

		act(() => {
			store.dispatch(api.util.invalidateTags(['Job', 'Pipeline']));
		});

		await waitFor(() => expect(requests).toHaveLength(10));
		expect(new Set(requests).size).toBe(5);
	});

	it('WHEN only the job lists are invalidated, as most job events do THEN the failed count is not asked again; the dead letters tag asks for it alone', async () => {
		const { backend } = busyAccount();
		const requests = serve(backend);
		const { store } = renderPage();
		await findEverySectionLoaded();
		const failedCounts = () =>
			requests.filter((request) => request === FAILED_REQUEST);

		act(() => {
			store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));
		});

		await waitFor(() => expect(requests).toHaveLength(8));
		await act(settle);
		expect(failedCounts()).toHaveLength(1);

		act(() => {
			store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		});

		await waitFor(() => expect(failedCounts()).toHaveLength(2));
		expect(requests).toHaveLength(9);
	});
});

function deferredAnswer(): { answer: Answer; release: () => void } {
	let release!: () => void;
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	return {
		answer: async () => {
			await held;
			return ok(BILLING_STATES.freeNeverSubscribed);
		},
		release,
	};
}
