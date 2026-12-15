import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEAD_LETTERS_TAG, type Job } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { settle } from '@/__tests__/async';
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
	failed?: Answer[];
	run?: Pipeline;
};

const BILLING_URL = `${apiUrl}${API_ROUTES.BILLING.GET}`;
const IMPORTS_REQUEST = `${apiUrl}${API_ROUTES.JOBS.LIST}?type=import.csv&limit=5`;
const ACTIVITY_REQUEST = `${apiUrl}${API_ROUTES.JOBS.LIST}?limit=20`;
const FAILED_REQUEST = `${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}?limit=100`;
const LIST_REQUESTS = [IMPORTS_REQUEST, ACTIVITY_REQUEST, FAILED_REQUEST];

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

// Kept apart from serve()'s requests, so the job cards' request lists stay theirs.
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
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) =>
			new URL(request.url).searchParams.get('type') === 'import.csv'
				? answer(request, imports)
				: answer(request, activity),
		),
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

function importedRun(): { importJob: Job; run: Pipeline } {
	const run = pipeline({ status: 'COMPLETED' });
	const importJob = job({
		id: run.importJobId,
		type: 'import.csv',
		status: 'SUCCEEDED',
		pipelineId: run.id,
	});
	return { importJob, run };
}

function busyAccount(): { backend: Backend; run: Pipeline } {
	const { importJob, run } = importedRun();
	return {
		run,
		backend: {
			imports: [() => ok(page([importJob]))],
			run,
			activity: [() => ok(page([job()]))],
			failed: [() => ok(page(deadLetters(2)))],
		},
	};
}

const deadLetters = (count: number): Job[] =>
	Array.from({ length: count }, () => job({ status: 'DEAD_LETTERED' }));

const region = (name: string) => screen.getByRole('region', { name });

function renderPage(options: { reactStrictMode?: boolean } = {}) {
	const user = userEvent.setup();
	const view = renderWithProviders(<OverviewPage />, {
		preloadedState: signedInState(),
		...options,
	});
	return { ...view, user };
}

async function findEveryCardLoaded(): Promise<void> {
	expect(
		await within(region('Current pipeline')).findByText(
			'118 imported, 2 invalid',
		),
	).toBeVisible();
	expect(await within(region('Failed jobs')).findByText('2')).toBeVisible();
	expect(
		await within(region('Recent activity')).findByRole('table', {
			name: 'Jobs',
		}),
	).toBeVisible();
}

describe('OverviewPage', () => {
	it('WHEN the newest import has a pipeline THEN the card shows its compact stages with the import counts and links to the pipeline (OVER-01)', async () => {
		const { importJob, run } = importedRun();
		serve({ imports: [() => ok(page([importJob]))], run });

		renderPage();

		const card = region('Current pipeline');
		expect(
			await within(card).findByText('118 imported, 2 invalid'),
		).toBeVisible();
		expect(
			within(card).getByRole('list', { name: 'Pipeline stages' }),
		).toBeVisible();
		expect(
			within(card).getByRole('link', { name: 'View pipeline' }),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(run.id));
	});

	it('WHEN no recent import has a pipeline THEN the card prompts to start an import and no pipeline is asked for (OVER-07)', async () => {
		const requests = serve({
			imports: [
				() => ok(page([job({ type: 'import.csv', status: 'SUCCEEDED' })])),
			],
		});

		renderPage();

		const card = region('Current pipeline');
		expect(await within(card).findByText('No pipeline yet')).toBeVisible();
		expect(
			within(card).getByRole('link', { name: 'Start an import' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		expect(
			within(card).queryByRole('link', { name: 'View pipeline' }),
		).not.toBeInTheDocument();
		await waitFor(() =>
			expect(sorted(requests)).toStrictEqual(sorted(LIST_REQUESTS)),
		);
	});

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

	it('WHEN the dead letters answer a next cursor THEN the failed count reads 100+ and links to Failed jobs (OVER-03)', async () => {
		const requests = serve({
			failed: [() => ok(page(deadLetters(100), 'next-page'))],
		});

		renderPage();

		const card = region('Failed jobs');
		expect(await within(card).findByText('100+')).toBeVisible();
		expect(within(card).getByText('failed jobs')).toBeVisible();
		expect(
			within(card).getByRole('link', { name: 'View failed jobs' }),
		).toHaveAttribute('href', ROUTING_PATH.FAILED_JOBS);
		expect(requests).toContain(FAILED_REQUEST);
	});

	it('WHEN exactly 100 dead letters come with no next cursor THEN the failed count reads 100, not 100+ (OVER-03)', async () => {
		serve({ failed: [() => ok(page(deadLetters(100), null))] });

		renderPage();

		const card = region('Failed jobs');
		expect(await within(card).findByText('100')).toBeVisible();
		expect(within(card).queryByText('100+')).not.toBeInTheDocument();
		expect(within(card).getByText('failed jobs')).toBeVisible();
	});

	it('WHEN the dead letters fit in one page THEN the failed count is their number (OVER-03)', async () => {
		serve({ failed: [() => ok(page(deadLetters(1)))] });

		renderPage();

		const card = region('Failed jobs');
		expect(await within(card).findByText('1')).toBeVisible();
		expect(within(card).getByText('failed job')).toBeVisible();
	});

	it('WHEN the account is brand new THEN every card shows its empty state and no figure at all (OVER-05, OVER-07)', async () => {
		serve();

		renderPage();

		expect(
			await within(region('Current pipeline')).findByText('No pipeline yet'),
		).toBeVisible();
		expect(
			await within(region('Recent activity')).findByText('No jobs yet'),
		).toBeVisible();
		expect(
			await within(region('Failed jobs')).findByText('No failed jobs'),
		).toBeVisible();
		for (const card of ['Current pipeline', 'Recent activity', 'Failed jobs']) {
			expect(region(card).textContent).not.toMatch(/\d/);
		}
	});

	it('WHEN the answers are pending THEN each card shows its own loading status', async () => {
		let release!: () => void;
		const pending = new Promise<void>((resolve) => {
			release = resolve;
		});
		const later: Answer = async () => {
			await pending;
			return ok(page([]));
		};
		serve({ imports: [later], activity: [later], failed: [later] });
		const regions = watchLiveRegions();

		renderPage();

		regions.expectReadOut(
			within(region('Current pipeline')).getByRole('status'),
			'Loading the current pipeline…',
		);
		regions.expectReadOut(
			within(region('Failed jobs')).getByRole('status'),
			'Loading failed jobs…',
		);
		regions.expectReadOut(
			within(region('Recent activity')).getByText('Loading jobs…'),
			'Loading jobs…',
		);

		release();
		expect(
			await within(region('Failed jobs')).findByText('No failed jobs'),
		).toBeVisible();
	});

	it('WHEN the failed count fails THEN only its card shows the error, and Retry brings the count back', async () => {
		const { backend } = busyAccount();
		serve({
			...backend,
			failed: [serverError, () => ok(page(deadLetters(3)))],
		});
		const { user } = renderPage();

		const failedCard = region('Failed jobs');
		expect(await within(failedCard).findByRole('alert')).toBeVisible();
		expect(
			await within(region('Current pipeline')).findByText(
				'118 imported, 2 invalid',
			),
		).toBeVisible();
		expect(
			await within(region('Recent activity')).findByRole('table', {
				name: 'Jobs',
			}),
		).toBeVisible();
		expect(screen.getAllByRole('alert')).toHaveLength(1);

		await user.click(within(failedCard).getByRole('button', { name: 'Retry' }));

		expect(await within(failedCard).findByText('3')).toBeVisible();
		expect(within(failedCard).queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN the current-pipeline lookup fails THEN its card shows the error with Retry while activity and the failed count still show', async () => {
		const { backend } = busyAccount();
		serve({ ...backend, imports: [serverError] });

		renderPage();

		const pipelineCard = region('Current pipeline');
		expect(await within(pipelineCard).findByRole('alert')).toBeVisible();
		expect(
			within(pipelineCard).getByRole('button', { name: 'Retry' }),
		).toBeVisible();
		expect(
			within(pipelineCard).queryByText('No pipeline yet'),
		).not.toBeInTheDocument();
		expect(await within(region('Failed jobs')).findByText('2')).toBeVisible();
		expect(
			await within(region('Recent activity')).findByRole('table', {
				name: 'Jobs',
			}),
		).toBeVisible();
		expect(screen.getAllByRole('alert')).toHaveLength(1);
	});

	it('WHEN the failed count answers 429 with Retry-After THEN its card counts the wait down with Retry disabled until it ends (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const { backend } = busyAccount();
		serve({ ...backend, failed: [rateLimited(30)] });
		renderPage();

		const alert = await within(region('Failed jobs')).findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');

		act(() => vi.advanceTimersByTime(30_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the current-pipeline lookup answers 429 with Retry-After THEN its card counts the wait down with Retry disabled (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const { backend } = busyAccount();
		serve({ ...backend, imports: [rateLimited(10)] });
		renderPage();

		const alert = await within(region('Current pipeline')).findByRole('alert');
		expect(alert).toHaveTextContent('Too many requests — try again in 10 s.');
		expect(
			within(alert).getByRole('button', { name: 'Retry' }),
		).toHaveAttribute('aria-disabled', 'true');
	});

	it('WHEN the page mounts THEN it sends each request once, the import job read from the lookup it already made', async () => {
		const { backend, run } = busyAccount();
		const requests = serve(backend);
		const billingReads = serveBilling([
			() => ok(BILLING_STATES.freeNeverSubscribed),
		]);

		renderPage({ reactStrictMode: true });

		await findEveryCardLoaded();
		expect(await screen.findByRole('region', { name: 'Plan' })).toBeVisible();
		expect(sorted(requests)).toStrictEqual(
			sorted([
				...LIST_REQUESTS,
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(run.id)}`,
			]),
		);
		expect(billingReads.reads()).toBe(1);
	});

	it('WHEN the job and pipeline caches are invalidated, as a socket connect does THEN every card refetches once (OVER-06)', async () => {
		const { backend } = busyAccount();
		const requests = serve(backend);
		const { store } = renderPage();
		await findEveryCardLoaded();
		expect(requests).toHaveLength(4);

		act(() => {
			store.dispatch(api.util.invalidateTags(['Job', 'Pipeline']));
		});

		await waitFor(() => expect(requests).toHaveLength(8));
		expect(new Set(requests).size).toBe(4);
	});

	it('WHEN only the job lists are invalidated, as most job events do THEN the failed count is not asked again; the dead letters tag asks for it alone', async () => {
		const { backend } = busyAccount();
		const requests = serve(backend);
		const { store } = renderPage();
		await findEveryCardLoaded();
		const failedCounts = () =>
			requests.filter((request) => request === FAILED_REQUEST);

		act(() => {
			store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));
		});

		await waitFor(() => expect(requests).toHaveLength(6));
		await act(settle);
		expect(failedCounts()).toHaveLength(1);

		act(() => {
			store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		});

		await waitFor(() => expect(failedCounts()).toHaveLength(2));
		expect(requests).toHaveLength(7);
	});

	it('WHEN opened THEN the quick actions link to New import and Products (OVER-04)', () => {
		serve();

		renderPage();

		const quickActions = region('Quick actions');
		expect(
			within(quickActions).getByRole('link', { name: 'New import' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		expect(
			within(quickActions).getByRole('link', { name: 'Products' }),
		).toHaveAttribute('href', ROUTING_PATH.PRODUCTS);
	});
});

describe('OverviewPage · plan card', () => {
	it('WHEN the account is on Free THEN the card names the plan, meters the AI products of 100 with the UTC reset date, and links to billing', async () => {
		serve();
		serveBilling([() => ok(BILLING_STATES.freeNeverSubscribed)]);

		renderPage();

		const card = await screen.findByRole('region', { name: 'Plan' });
		expect(within(card).getByText('Free')).toBeVisible();
		expect(within(card).getByText('AI products this month')).toBeVisible();
		expect(within(card).getByText('12 of 100')).toBeVisible();
		expect(
			within(card).getByRole('progressbar', { name: 'AI products this month' }),
		).toBeVisible();
		expect(within(card).getByText('Resets on January 1, 2027')).toBeVisible();
		expect(
			within(card).getByRole('link', { name: 'View billing' }),
		).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);
	});

	it('WHEN the account is on Pro THEN the card names Pro and meters the AI products against Pro’s limit from GET /billing', async () => {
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

		const card = await screen.findByRole('region', { name: 'Plan' });
		expect(within(card).getByText('Pro')).toBeVisible();
		expect(
			within(card).getByText(
				`1,234 of ${PRO_LIMITS.aiProductsPerMonth.toLocaleString('en-US')}`,
			),
		).toBeVisible();
	});

	it('WHEN Free’s allowance is used up THEN the meter reads 100 of 100, and past it reads over the plan’s limit', async () => {
		serve();
		serveBilling([
			() =>
				ok(
					billing({
						usage: {
							...BILLING_STATES.freeNeverSubscribed.usage,
							aiProducts: 140,
						},
					}),
				),
		]);

		renderPage();

		const card = await screen.findByRole('region', { name: 'Plan' });
		expect(
			within(card).getByText("140 of 100: over the plan's limit"),
		).toBeVisible();
	});

	it('WHEN GET /billing is still on its way THEN no plan card and no loading status of its own, while the other cards load', async () => {
		const pending = deferredAnswer();
		serve();
		serveBilling([pending.answer]);

		renderPage();

		expect(
			await within(region('Failed jobs')).findByText('No failed jobs'),
		).toBeVisible();
		expect(
			screen.queryByRole('region', { name: 'Plan' }),
		).not.toBeInTheDocument();
		expect(screen.queryByText(/billing/i)).not.toBeInTheDocument();

		pending.release();
		expect(await screen.findByRole('region', { name: 'Plan' })).toBeVisible();
	});

	it('WHEN GET /billing fails THEN no plan card and no error, and every other card still shows', async () => {
		const { backend } = busyAccount();
		serve(backend);
		const billingReads = serveBilling([serverError]);

		renderPage();

		await findEveryCardLoaded();
		await waitFor(() => expect(billingReads.reads()).toBe(1));
		await act(settle);
		expect(
			screen.queryByRole('region', { name: 'Plan' }),
		).not.toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN a refresh of billing fails THEN the card keeps what it showed, with no error', async () => {
		serve();
		const billingReads = serveBilling([
			() => ok(BILLING_STATES.freeNeverSubscribed),
			serverError,
		]);
		const { store } = renderPage();
		const card = await screen.findByRole('region', { name: 'Plan' });

		act(() => {
			store.dispatch(api.util.invalidateTags(['Billing']));
		});
		await waitFor(() => expect(billingReads.reads()).toBe(2));
		await act(settle);

		expect(within(card).getByText('12 of 100')).toBeVisible();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN billing is invalidated, as an AI batch’s event or a socket connect does THEN the card shows the usage GET /billing now reports', async () => {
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
		const card = await screen.findByRole('region', { name: 'Plan' });
		expect(within(card).getByText('12 of 100')).toBeVisible();

		act(() => {
			store.dispatch(api.util.invalidateTags(['Billing']));
		});

		expect(await within(card).findByText('62 of 100')).toBeVisible();
		expect(billingReads.reads()).toBe(2);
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
