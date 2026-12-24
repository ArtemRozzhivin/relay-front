import { StrictMode } from 'react';
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http } from 'msw';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';

import type { AppStore } from '@/app/store';

import {
	DEAD_LETTERS_TAG,
	type DeadLetterErrorCode,
	type Job,
	jobApi,
} from '@/entities/job';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';
import { toast } from '@/shared/ui';

import { deferred, settle, waitForCountdown } from '@/__tests__/async';
import { deadLetterCounts, job, jobError } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { FailedJobsPage } from './failed-jobs';

const flags = vi.hoisted(() => ({ testJobTypes: true }));

vi.mock('@/shared/config', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/shared/config')>()),
	get TEST_JOB_TYPES_ENABLED() {
		return flags.testJobTypes;
	},
}));

const ORIGINAL_TZ = process.env.TZ;

const PIPELINE_ID = '3f1e2d4c-5b6a-4798-8a9b-0c1d2e3f4a5b';

const FROM = '2026-12-01T00:00:00+02:00';
const TO = '2026-12-02T00:00:00+02:00';

const COUNTS: Record<DeadLetterErrorCode, number> = {
	TERMINAL_FAILURE: 2,
	ATTEMPTS_EXHAUSTED: 1200,
	DELIVERY_ABANDONED: 0,
};

const TAB = {
	TERMINAL_FAILURE: "Can't be fixed by retrying",
	ATTEMPTS_EXHAUSTED: 'Gave up after retries',
	DELIVERY_ABANDONED: 'Workers lost it',
} as const;

// Relay's settledBefore: the end every Retry all is fixed to.
const SETTLED_BEFORE = '2026-12-07T09:59:52.000Z';

type BulkBody = Record<string, unknown>;

type BulkAnswer =
	| { redriven: number; remaining: number }
	| (() => Response | Promise<Response>);

type CountsAnswer =
	Record<DeadLetterErrorCode, number> | (() => Response | Promise<Response>);

function answerCountsAndRedrive({
	counts = () => COUNTS,
	loop = [],
}: {
	counts?: (params: URLSearchParams) => CountsAnswer;
	loop?: BulkAnswer[];
} = {}) {
	const countReads: URLSearchParams[] = [];
	const posts: BulkBody[] = [];
	server.use(
		http.get(
			`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`,
			({ request }) => {
				const params = new URL(request.url).searchParams;
				countReads.push(params);
				const answer = counts(params);
				return typeof answer === 'function'
					? answer()
					: ok(deadLetterCounts(answer, SETTLED_BEFORE));
			},
		),
		http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, async ({ request }) => {
			posts.push((await request.json()) as BulkBody);
			const answer = loop[posts.length - 1];
			if (answer === undefined) {
				return fail(500, 'INTERNAL_ERROR', 'No answer scripted for this call');
			}
			return typeof answer === 'function'
				? answer()
				: ok(answer, { status: 202 });
		}),
	);
	return { countReads, posts };
}

// Retry all's second read: the window fixed at settledBefore.
const isWindowRead = (params: URLSearchParams): boolean =>
	params.get('deadLetteredTo') === SETTLED_BEFORE;

const rateLimited = (seconds?: number) => () =>
	fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
		headers: seconds === undefined ? {} : { 'Retry-After': String(seconds) },
	});

type ListAnswer = Job[] | { items: Job[]; next: string } | Response;

function answerDeadLetters(
	answer: (params: URLSearchParams) => ListAnswer = () => [deadBatch()],
): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const answered = answer(url.searchParams);
			if (answered instanceof Response) return answered;
			return Array.isArray(answered)
				? ok(page(answered))
				: ok(page(answered.items, answered.next));
		}),
	);
	return searches;
}

function deadBatch(overrides: Partial<Job> = {}): Job {
	return job({
		type: 'ai.enrich',
		status: 'DEAD_LETTERED',
		pipelineId: PIPELINE_ID,
		error: jobError('ATTEMPTS_EXHAUSTED', {
			message: 'A service the job calls is busy; retry after 60000 ms',
		}),
		...overrides,
	});
}

function deadImport(overrides: Partial<Job> = {}): Job {
	return job({
		type: 'import.csv',
		status: 'DEAD_LETTERED',
		error: jobError('TERMINAL_FAILURE'),
		...overrides,
	});
}

function renderPage(searchParams = '', { store }: { store?: AppStore } = {}) {
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const user = userEvent.setup();
	const view = renderWithProviders(
		<StrictMode>
			<FailedJobsPage />
		</StrictMode>,
		{ searchParams, onUrlUpdate, store },
	);
	return { ...view, user, onUrlUpdate };
}

function lastUrl(onUrlUpdate: Mock<OnUrlUpdateFunction>): URLSearchParams {
	return onUrlUpdate.mock.lastCall?.[0].searchParams ?? new URLSearchParams();
}

const tab = (errorCode: DeadLetterErrorCode) =>
	screen.getByRole('tab', { name: new RegExp(`^${TAB[errorCode]}`) });

const refreshCounts = () =>
	screen.getByRole('button', { name: 'Refresh counts' });

const retryAll = () => screen.getByRole('button', { name: 'Retry all' });

async function countsShown(): Promise<void> {
	await screen.findByRole('tab', { name: `${TAB.TERMINAL_FAILURE} 2` });
	await screen.findByRole('tab', { name: `${TAB.ATTEMPTS_EXHAUSTED} 1,200` });
	await screen.findByRole('tab', { name: `${TAB.DELIVERY_ABANDONED} 0` });
}

async function pickType(user: UserEvent, option: string): Promise<void> {
	await user.click(screen.getByRole('combobox', { name: 'Type' }));
	await user.click(await screen.findByRole('option', { name: option }));
}

function setDate(
	label: 'Failed from' | 'Failed before',
	value: string,
	{ badInput = false }: { badInput?: boolean } = {},
) {
	const input = screen.getByLabelText(label);
	// jsdom has no partly filled datetime-local: a browser reports one as '' with badInput.
	Object.defineProperty(input, 'validity', {
		configurable: true,
		value: { badInput },
	});
	fireEvent.change(input, { target: { value } });
}

function rowOf(subject: Job): HTMLElement {
	const link = screen
		.getAllByRole('link')
		.find(
			(candidate) =>
				candidate.getAttribute('href') === ROUTING_PATH.JOB_DETAILS(subject.id),
		);
	const row = link?.closest('tr');
	if (!row) throw new Error(`No row for job ${subject.id}`);
	return row;
}

afterEach(() => {
	process.env.TZ = ORIGINAL_TZ;
	flags.testJobTypes = true;
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('FailedJobsPage: counts per reason', () => {
	it('WHEN the page opens in Strict Mode THEN exactly one counts read goes, with no filter, nothing is POSTed, and each tab shows its count (FAIL-02, FAIL-03)', async () => {
		const { countReads, posts } = answerCountsAndRedrive();
		answerDeadLetters();

		renderPage();
		await countsShown();
		await act(settle);

		expect(
			screen.getAllByRole('tab').map((trigger) => trigger.textContent),
		).toStrictEqual([
			`${TAB.TERMINAL_FAILURE} 2`,
			`${TAB.ATTEMPTS_EXHAUSTED} 1,200`,
			`${TAB.DELIVERY_ABANDONED} 0`,
		]);
		expect(countReads.map((params) => params.toString())).toStrictEqual(['']);
		expect(posts).toHaveLength(0);
	});

	it("WHEN the page is reloaded three times within a minute THEN each load reads the counts once and POSTs nothing, and Retry all's dialog still opens from counts alone", async () => {
		const { countReads, posts } = answerCountsAndRedrive();
		answerDeadLetters();
		for (let load = 1; load <= 3; load += 1) {
			const view = renderPage();
			await countsShown();
			await act(settle);
			if (load < 3) view.unmount();
		}

		expect(countReads).toHaveLength(3);
		expect(posts).toHaveLength(0);

		await screen.findByRole('table', { name: 'Failed jobs' });
		await userEvent.setup().click(retryAll());

		expect(await screen.findByRole('dialog')).toHaveAccessibleName(
			'Retry 2 failed jobs?',
		);
		expect(countReads).toHaveLength(5);
		expect(posts).toHaveLength(0);
	});

	it('WHEN a reason has failed jobs THEN its count takes the failed tone; a reason with none stays muted', async () => {
		answerCountsAndRedrive();
		answerDeadLetters();

		renderPage();
		await countsShown();

		const countIn = (errorCode: DeadLetterErrorCode) =>
			tab(errorCode).querySelector('[data-slot="count-badge"]');
		expect(countIn('TERMINAL_FAILURE')).toHaveAttribute('data-tone', 'failed');
		expect(countIn('ATTEMPTS_EXHAUSTED')).toHaveAttribute(
			'data-tone',
			'failed',
		);
		expect(countIn('DELIVERY_ABANDONED')).toHaveAttribute('data-tone', 'muted');
	});

	it('WHEN the counts are on their way THEN each tab already holds the badge, with a spinner in it, which screen readers skip', async () => {
		const held = deferred();
		answerCountsAndRedrive({
			counts: () => async () => {
				await held.promise;
				return ok(deadLetterCounts(COUNTS, SETTLED_BEFORE));
			},
		});
		answerDeadLetters();

		renderPage();

		const badge = tab('TERMINAL_FAILURE').querySelector(
			'[data-slot="count-badge"]',
		);
		expect(badge?.querySelector('svg')).toBeInTheDocument();
		expect(tab('TERMINAL_FAILURE')).toHaveAccessibleName(TAB.TERMINAL_FAILURE);
		held.resolve();
		await countsShown();
		expect(
			tab('TERMINAL_FAILURE').querySelector('[data-slot="count-badge"]'),
		).toBe(badge);
	});

	it('WHEN the type and the dates change THEN the counts are read again with them, never with the reason; WHEN only the tab changes THEN they are not (FAIL-03)', async () => {
		const { countReads, posts } = answerCountsAndRedrive({
			counts: (params) =>
				params.has('type')
					? {
							TERMINAL_FAILURE: 0,
							ATTEMPTS_EXHAUSTED: 7,
							DELIVERY_ABANDONED: 1,
						}
					: COUNTS,
		});
		const searches = answerDeadLetters();
		const { user } = renderPage();
		await countsShown();

		await user.click(tab('ATTEMPTS_EXHAUSTED'));
		await act(settle);
		expect(countReads).toHaveLength(1);

		await pickType(user, 'Images');
		expect(
			await screen.findByRole('tab', { name: `${TAB.ATTEMPTS_EXHAUSTED} 7` }),
		).toBeInTheDocument();
		setDate('Failed from', '2026-12-01T10:00');
		await waitFor(() => expect(searches.at(-1)).toMatch(/deadLetteredFrom=/));
		await waitFor(() => expect(countReads).toHaveLength(3));
		await act(settle);

		expect(countReads.map((params) => [...params.keys()])).toStrictEqual([
			[],
			['type'],
			['type', 'deadLetteredFrom'],
		]);
		expect(countReads[2].get('deadLetteredFrom')).toBe(
			new URLSearchParams(searches.at(-1)).get('deadLetteredFrom'),
		);
		expect(posts).toHaveLength(0);
	});

	it('WHEN the page opens while its counts are still cached, as the sidebar badge keeps the unfiltered ones THEN it shows them and reads them again', async () => {
		const remaining = { ...COUNTS };
		const { countReads } = answerCountsAndRedrive({
			counts: () => ({ ...remaining }),
		});
		answerDeadLetters();
		const first = renderPage();
		await countsShown();
		const badge = first.store.dispatch(
			jobApi.endpoints.getDeadLetterCounts.initiate({}),
		);
		first.unmount();
		remaining.ATTEMPTS_EXHAUSTED = 30;

		renderPage('', { store: first.store });

		expect(
			screen.getByRole('tab', { name: `${TAB.ATTEMPTS_EXHAUSTED} 1,200` }),
		).toBeInTheDocument();
		expect(
			await screen.findByRole('tab', { name: `${TAB.ATTEMPTS_EXHAUSTED} 30` }),
		).toBeInTheDocument();
		expect(countReads).toHaveLength(2);
		badge.unsubscribe();
	});

	it('WHEN Refresh counts is pressed THEN the counts are read once more and shown', async () => {
		const remaining = { ...COUNTS };
		const { countReads, posts } = answerCountsAndRedrive({
			counts: () => ({ ...remaining }),
		});
		answerDeadLetters();
		const { user } = renderPage();
		await countsShown();
		remaining.ATTEMPTS_EXHAUSTED = 7;

		await user.click(refreshCounts());

		expect(
			await screen.findByRole('tab', { name: `${TAB.ATTEMPTS_EXHAUSTED} 7` }),
		).toBeInTheDocument();
		expect(countReads).toHaveLength(2);
		expect(posts).toHaveLength(0);
	});

	it('WHEN Refresh counts is pressed THEN it keeps the focus and reads as unavailable until the counts are in, and a press meanwhile asks nothing', async () => {
		const held = deferred();
		let hold = false;
		const { countReads } = answerCountsAndRedrive({
			counts: () =>
				hold
					? async () => {
							await held.promise;
							return ok(deadLetterCounts(COUNTS, SETTLED_BEFORE));
						}
					: COUNTS,
		});
		answerDeadLetters();
		const { user } = renderPage();
		await countsShown();
		hold = true;

		await user.click(refreshCounts());
		await waitFor(() =>
			expect(refreshCounts()).toHaveAttribute('aria-disabled', 'true'),
		);

		expect(refreshCounts()).toHaveFocus();
		expect(refreshCounts()).toBeEnabled();
		expect(countReads).toHaveLength(2);
		await user.click(refreshCounts());
		held.resolve();
		await waitFor(() =>
			expect(refreshCounts()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(refreshCounts()).toHaveFocus();
		await settle();
		expect(countReads).toHaveLength(2);
	});

	it('WHEN Refresh counts meets a rate limit THEN the wait is read out as it starts, not on each tick, and its end is read out', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		let limited = false;
		answerCountsAndRedrive({
			counts: () => (limited ? rateLimited(40) : COUNTS),
		});
		answerDeadLetters();
		const { user } = renderPage();
		await countsShown();
		limited = true;

		await user.click(refreshCounts());

		const news = await screen.findByText(
			'Too many requests — try again in 40 s.',
			{ selector: '[role="status"]' },
		);
		expect(screen.getByRole('timer')).toHaveAttribute('aria-live', 'off');
		await waitForCountdown();
		act(() => vi.advanceTimersByTime(1_000));
		expect(screen.getByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 39 s.',
		);
		expect(news).toHaveTextContent('Too many requests — try again in 40 s.');

		act(() => vi.advanceTimersByTime(39_000));
		expect(news).toHaveTextContent('You can try again now.');
	});

	it('WHEN the counts are rate limited THEN the wait copy shows and Refresh counts stays disabled until Retry-After passes, with nothing sent meanwhile (FAIL-11)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const error = vi.spyOn(toast, 'error');
		let limited = true;
		const { countReads } = answerCountsAndRedrive({
			counts: () => (limited ? rateLimited(40) : COUNTS),
		});
		answerDeadLetters();
		const { user } = renderPage();

		expect(await screen.findByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 40 s.',
		);
		expect(refreshCounts()).toHaveAttribute('aria-disabled', 'true');
		expect(tab('TERMINAL_FAILURE')).toHaveAccessibleName(TAB.TERMINAL_FAILURE);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(error).not.toHaveBeenCalled();
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(39_000));
		expect(screen.getByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 1 s.',
		);
		expect(refreshCounts()).toHaveAttribute('aria-disabled', 'true');

		act(() => vi.advanceTimersByTime(1_000));
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(refreshCounts()).toHaveAttribute('aria-disabled', 'false');
		expect(countReads).toHaveLength(1);

		limited = false;
		await user.click(refreshCounts());
		await countsShown();
		expect(countReads).toHaveLength(2);
	});

	it('WHEN the page opens again after a 429 on the counts whose wait has passed THEN no wait shows, and the counts read again show with Refresh counts enabled', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		let limited = true;
		const { countReads } = answerCountsAndRedrive({
			counts: () => (limited ? rateLimited(10) : COUNTS),
		});
		answerDeadLetters();
		const first = renderPage();
		expect(await screen.findByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 10 s.',
		);
		first.unmount();
		act(() => vi.advanceTimersByTime(30_000));
		limited = false;

		renderPage('', { store: first.store });

		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		await countsShown();
		await act(settle);
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(refreshCounts()).toHaveAttribute('aria-disabled', 'false');
		expect(countReads).toHaveLength(2);
	});

	it('WHEN the counts fail on the server THEN they say so with the reference, and every tab shows a dash for its number, which screen readers skip', async () => {
		answerCountsAndRedrive({
			counts: () => () => fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		});
		answerDeadLetters();

		renderPage();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(/^Couldn't load the counts\. /);
		expect(alert).toHaveTextContent(/Reference: [0-9a-f-]{36}$/);
		for (const code of Object.keys(TAB) as DeadLetterErrorCode[]) {
			expect(tab(code)).toHaveAccessibleName(TAB[code]);
			expect(tab(code)).toHaveTextContent(`${TAB[code]} –`);
		}
		expect(refreshCounts()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN a refresh of the counts fails THEN each tab keeps the number it had, beside the error', async () => {
		let failing = false;
		answerCountsAndRedrive({
			counts: () =>
				failing
					? () => fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: COUNTS,
		});
		answerDeadLetters();
		const { user } = renderPage();
		await countsShown();
		failing = true;

		await user.click(refreshCounts());

		expect(await screen.findByRole('alert')).toHaveTextContent(
			/^Couldn't load the counts\. /,
		);
		await countsShown();
	});

	it('WHEN the counts are rate limited without Retry-After THEN they say "try again shortly" with the reference, no wait shows, and Refresh counts stays enabled (FAIL-11)', async () => {
		answerCountsAndRedrive({ counts: () => rateLimited() });
		answerDeadLetters();

		renderPage();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(
			"Couldn't load the counts. Too many requests — try again shortly.",
		);
		expect(alert).toHaveTextContent(/Reference: [0-9a-f-]{36}$/);
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(tab('TERMINAL_FAILURE')).toHaveAccessibleName(TAB.TERMINAL_FAILURE);
		expect(refreshCounts()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the dead letters are invalidated, as a job joining or leaving them does THEN the list and the counts are read again; WHEN only the job lists are THEN neither is (FAIL-12)', async () => {
		const remaining = { ...COUNTS };
		const { countReads } = answerCountsAndRedrive({
			counts: () => ({ ...remaining }),
		});
		const searches = answerDeadLetters();
		const { store } = renderPage();
		await countsShown();
		await screen.findByRole('table', { name: 'Failed jobs' });

		act(() => {
			store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));
		});
		await act(settle);
		expect([searches.length, countReads.length]).toStrictEqual([1, 1]);

		remaining.TERMINAL_FAILURE = 3;
		act(() => {
			store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		});

		expect(
			await screen.findByRole('tab', { name: `${TAB.TERMINAL_FAILURE} 3` }),
		).toBeInTheDocument();
		expect([searches.length, countReads.length]).toStrictEqual([2, 2]);
	});
});

describe('FailedJobsPage: the reason tabs and the filters in the URL', () => {
	it('WHEN the tab panel takes keyboard focus THEN its outline is drawn inside, where the panel around it can’t clip it', async () => {
		answerCountsAndRedrive();
		answerDeadLetters();

		renderPage();
		await countsShown();

		const panel = screen.getByRole('tabpanel');
		expect(panel).toHaveAttribute('tabindex', '0');
		expect(panel).toHaveClass('focus-visible:-outline-offset-2');
	});

	it('WHEN the page opens without filters THEN the first tab is selected and the list is asked for that reason alone (FAIL-01, FAIL-02)', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters();

		renderPage();

		await screen.findByRole('table', { name: 'Failed jobs' });
		expect(tab('TERMINAL_FAILURE')).toHaveAttribute('aria-selected', 'true');
		expect(searches).toStrictEqual(['?errorCode=TERMINAL_FAILURE']);
		expect(screen.getByRole('combobox', { name: 'Type' })).toHaveTextContent(
			'Any type',
		);
		expect(screen.getByLabelText('Failed from')).toHaveValue('');
		expect(screen.getByLabelText('Failed before')).toHaveValue('');
	});

	it('WHEN a tab is picked THEN the filters stay as they were, a half-typed date included, and the list is asked for that reason with them', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		const { user } = renderPage('?type=ai.enrich');
		await screen.findByRole('table', { name: 'Failed jobs' });
		setDate('Failed from', '', { badInput: true });
		const halfTyped = screen.getByLabelText('Failed from');

		await user.click(tab('ATTEMPTS_EXHAUSTED'));

		await waitFor(() =>
			expect(searches.at(-1)).toBe(
				'?errorCode=ATTEMPTS_EXHAUSTED&type=ai.enrich',
			),
		);
		expect(screen.getByLabelText('Failed from')).toBe(halfTyped);
		expect(screen.getByRole('combobox', { name: 'Type' })).toHaveTextContent(
			'AI enrichment',
		);
	});

	it('WHEN a tab is picked THEN the URL holds its errorCode and the list is asked for that reason (FAIL-02)', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		const { user, onUrlUpdate } = renderPage();
		await screen.findByRole('table', { name: 'Failed jobs' });

		await user.click(tab('DELIVERY_ABANDONED'));

		await waitFor(() =>
			expect(searches.at(-1)).toBe('?errorCode=DELIVERY_ABANDONED'),
		);
		expect(lastUrl(onUrlUpdate).get('errorCode')).toBe('DELIVERY_ABANDONED');
		expect(tab('DELIVERY_ABANDONED')).toHaveAttribute('aria-selected', 'true');
	});

	it('WHEN the URL holds a reason, a type and a window THEN the list is asked with all four, the offsets sent as %2B, and the filters show them (FAIL-01, FAIL-04, X-URL-01)', async () => {
		process.env.TZ = 'Europe/Kyiv';
		answerCountsAndRedrive();
		const searches = answerDeadLetters();

		renderPage(
			`?errorCode=ATTEMPTS_EXHAUSTED&type=image.process&from=${encodeURIComponent(FROM)}&to=${encodeURIComponent(TO)}`,
		);

		await screen.findByRole('table', { name: 'Failed jobs' });
		expect(searches).toStrictEqual([
			'?errorCode=ATTEMPTS_EXHAUSTED&type=image.process' +
				'&deadLetteredFrom=2026-12-01T00%3A00%3A00%2B02%3A00' +
				'&deadLetteredTo=2026-12-02T00%3A00%3A00%2B02%3A00',
		]);
		expect(tab('ATTEMPTS_EXHAUSTED')).toHaveAttribute('aria-selected', 'true');
		expect(screen.getByRole('combobox', { name: 'Type' })).toHaveTextContent(
			'Images',
		);
		expect(screen.getByLabelText('Failed from')).toHaveValue(
			'2026-12-01T00:00',
		);
		expect(screen.getByLabelText('Failed before')).toHaveValue(
			'2026-12-02T00:00',
		);
	});

	it.each([
		'?errorCode=NOPE',
		'?type=bogus',
		'?from=yesterday',
		'?from=2026-12-01T00:00:00',
		'?to=2026-12-01T00:00:00 02:00',
		'?errorCode=terminal_failure&type=csv&from=1&to=2',
	])(
		'WHEN the URL holds an unknown value (%s) THEN nothing is sent for it and the defaults show (X-URL-01)',
		async (search) => {
			answerCountsAndRedrive();
			const searches = answerDeadLetters();

			renderPage(search);

			await screen.findByRole('table', { name: 'Failed jobs' });
			expect(searches).toStrictEqual(['?errorCode=TERMINAL_FAILURE']);
			expect(tab('TERMINAL_FAILURE')).toHaveAttribute('aria-selected', 'true');
			expect(screen.getByRole('combobox', { name: 'Type' })).toHaveTextContent(
				'Any type',
			);
		},
	);

	it('WHEN the URL holds a window whose start is not before its end THEN neither date is sent, the error shows, and Retry all is disabled (FAIL-04)', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters();

		renderPage(
			`?from=${encodeURIComponent(TO)}&to=${encodeURIComponent(FROM)}`,
		);

		await screen.findByRole('table', { name: 'Failed jobs' });
		expect(searches).toStrictEqual(['?errorCode=TERMINAL_FAILURE']);
		expect(screen.getByRole('alert')).toHaveTextContent(
			'“Failed from” must be before “Failed before”.',
		);
		expect(retryAll()).toHaveAttribute('aria-disabled', 'true');
	});

	it('WHEN dates are picked THEN the URL holds them as instants with the local offset, and the list is asked with them encoded (FAIL-04)', async () => {
		process.env.TZ = 'Europe/Kyiv';
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		const { onUrlUpdate } = renderPage();
		await screen.findByRole('table', { name: 'Failed jobs' });

		setDate('Failed from', '2026-12-01T10:00');
		await waitFor(() =>
			expect(lastUrl(onUrlUpdate).get('from')).toBe(
				'2026-12-01T10:00:00+02:00',
			),
		);
		setDate('Failed before', '2026-12-01T18:30');

		await waitFor(() =>
			expect(searches.at(-1)).toBe(
				'?errorCode=TERMINAL_FAILURE' +
					'&deadLetteredFrom=2026-12-01T10%3A00%3A00%2B02%3A00' +
					'&deadLetteredTo=2026-12-01T18%3A30%3A00%2B02%3A00',
			),
		);
		expect(lastUrl(onUrlUpdate).get('to')).toBe('2026-12-01T18:30:00+02:00');
		expect(onUrlUpdate.mock.lastCall?.[0].queryString).toContain('%2B02:00');
	});

	it('WHEN "45" is typed into the minutes of a date THEN the list is asked once, for :45', async () => {
		process.env.TZ = 'Europe/Kyiv';
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		renderPage(`?from=${encodeURIComponent(FROM)}`);
		await screen.findByRole('table', { name: 'Failed jobs' });

		setDate('Failed from', '2026-12-01T00:04');
		setDate('Failed from', '2026-12-01T00:45');

		await waitFor(() => expect(searches).toHaveLength(2));
		await settle();
		expect(searches).toHaveLength(2);
		expect(searches[1]).toBe(
			'?errorCode=TERMINAL_FAILURE&deadLetteredFrom=2026-12-01T00%3A45%3A00%2B02%3A00',
		);
	});

	it('WHEN "Failed from" is set at or after "Failed before" THEN the error shows on both inputs and nothing is sent until it is fixed (FAIL-04)', async () => {
		process.env.TZ = 'Europe/Kyiv';
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		const { onUrlUpdate } = renderPage(
			`?from=${encodeURIComponent(FROM)}&to=${encodeURIComponent(TO)}`,
		);
		await screen.findByRole('table', { name: 'Failed jobs' });
		const updates = onUrlUpdate.mock.calls.length;

		setDate('Failed from', '2026-12-02T00:00');

		const error = screen.getByRole('alert');
		expect(error).toHaveTextContent(
			'“Failed from” must be before “Failed before”.',
		);
		for (const label of ['Failed from', 'Failed before'] as const) {
			const input = screen.getByLabelText(label);
			expect(input).toHaveAttribute('aria-invalid', 'true');
			expect(input).toHaveAccessibleDescription(
				'“Failed from” must be before “Failed before”.',
			);
		}
		expect(retryAll()).toHaveAttribute('aria-disabled', 'true');
		await act(settle);
		expect(searches).toHaveLength(1);
		expect(onUrlUpdate.mock.calls).toHaveLength(updates);

		setDate('Failed before', '2026-12-03T00:00');

		await waitFor(() => expect(searches).toHaveLength(2));
		expect(searches[1]).toBe(
			'?errorCode=TERMINAL_FAILURE' +
				'&deadLetteredFrom=2026-12-02T00%3A00%3A00%2B02%3A00' +
				'&deadLetteredTo=2026-12-03T00%3A00%3A00%2B02%3A00',
		);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it.each([
		['one of its parts is cleared', '', true],
		['its year is still being typed', '0202-12-01T10:00', false],
		['its year is still being typed, as 0002', '0002-12-01T10:00', false],
	])(
		'WHEN "Failed from" is half typed, as when %s THEN its bound stays in the URL and the list and Retry all is disabled; WHEN it is left so THEN it says so, until it is finished (FAIL-04)',
		async (_case, value, badInput) => {
			process.env.TZ = 'Europe/Kyiv';
			answerCountsAndRedrive();
			const searches = answerDeadLetters();
			const { onUrlUpdate } = renderPage(
				`?from=${encodeURIComponent(FROM)}&to=${encodeURIComponent(TO)}`,
			);
			await screen.findByRole('table', { name: 'Failed jobs' });
			await waitFor(() =>
				expect(retryAll()).toHaveAttribute('aria-disabled', 'false'),
			);
			const updates = onUrlUpdate.mock.calls.length;
			const from = screen.getByLabelText('Failed from');

			setDate('Failed from', value, { badInput });

			expect(from).toHaveValue(value);
			expect(screen.queryByRole('alert')).not.toBeInTheDocument();
			expect(from).not.toHaveAttribute('aria-invalid');
			expect(retryAll()).toHaveAttribute('aria-disabled', 'true');

			fireEvent.blur(from);

			const message = '“Failed from” needs a full date and time.';
			expect(screen.getByRole('alert')).toHaveTextContent(message);
			expect(from).toHaveAttribute('aria-invalid', 'true');
			expect(from).toHaveAccessibleDescription(message);
			expect(screen.getByLabelText('Failed before')).not.toHaveAttribute(
				'aria-invalid',
			);
			expect(retryAll()).toHaveAttribute('aria-disabled', 'true');
			await act(settle);
			expect(onUrlUpdate.mock.calls).toHaveLength(updates);
			expect(searches).toHaveLength(1);

			setDate('Failed from', '2026-12-01T06:00');

			await waitFor(() =>
				expect(lastUrl(onUrlUpdate).get('from')).toBe(
					'2026-12-01T06:00:00+02:00',
				),
			);
			expect(lastUrl(onUrlUpdate).get('to')).toBe(TO);
			expect(screen.queryByRole('alert')).not.toBeInTheDocument();
			expect(retryAll()).toHaveAttribute('aria-disabled', 'false');
		},
	);

	it('WHEN a date is emptied whole THEN its bound leaves the URL and the list', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		const { onUrlUpdate } = renderPage(`?from=${encodeURIComponent(FROM)}`);
		await screen.findByRole('table', { name: 'Failed jobs' });

		setDate('Failed from', '');

		await waitFor(() =>
			expect(searches.at(-1)).toBe('?errorCode=TERMINAL_FAILURE'),
		);
		expect(lastUrl(onUrlUpdate).has('from')).toBe(false);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN Clear filters is pressed while a date is half typed THEN the dates leave the URL, the error goes, and the date inputs are new ones', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		const { user } = renderPage(`?from=${encodeURIComponent(FROM)}`);
		await screen.findByRole('table', { name: 'Failed jobs' });
		setDate('Failed from', '', { badInput: true });
		const halfTyped = screen.getByLabelText('Failed from');

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		await waitFor(() =>
			expect(searches.at(-1)).toBe('?errorCode=TERMINAL_FAILURE'),
		);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.getByLabelText('Failed from')).not.toBe(halfTyped);
		expect(screen.getByLabelText('Failed from')).toHaveValue('');
	});

	it('WHEN Clear filters is pressed from the keyboard while a date is half typed THEN focus stays in the filters, on the Type filter', async () => {
		answerCountsAndRedrive();
		answerDeadLetters();
		const { user } = renderPage(`?from=${encodeURIComponent(FROM)}`);
		await screen.findByRole('table', { name: 'Failed jobs' });
		const type = screen.getByRole('combobox', { name: 'Type' });
		setDate('Failed from', '', { badInput: true });
		screen.getByRole('button', { name: 'Clear filters' }).focus();

		await user.keyboard('{Enter}');

		await waitFor(() => expect(type).toHaveFocus());
		expect(screen.getByRole('combobox', { name: 'Type' })).toBe(type);
	});

	it('WHEN Clear filters is pressed THEN the type and the dates leave the URL and the tab stays', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		const { user, onUrlUpdate } = renderPage(
			`?errorCode=ATTEMPTS_EXHAUSTED&type=MOCK&from=${encodeURIComponent(FROM)}`,
		);
		await screen.findByRole('table', { name: 'Failed jobs' });

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		await waitFor(() =>
			expect(searches.at(-1)).toBe('?errorCode=ATTEMPTS_EXHAUSTED'),
		);
		expect(lastUrl(onUrlUpdate).toString()).toBe(
			'errorCode=ATTEMPTS_EXHAUSTED',
		);
		expect(screen.getByLabelText('Failed from')).toHaveValue('');
		expect(
			screen.queryByRole('button', { name: 'Clear filters' }),
		).not.toBeInTheDocument();
	});

	it('WHEN an inverted range is typed with no dates in the URL and Clear filters is pressed THEN the inputs and the error clear', async () => {
		answerCountsAndRedrive();
		answerDeadLetters();
		const { user } = renderPage();
		await screen.findByRole('table', { name: 'Failed jobs' });

		setDate('Failed before', '2026-12-01T00:00');
		setDate('Failed from', '2026-12-01T00:00');
		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.getByLabelText('Failed from')).toHaveValue('');
		expect(screen.getByLabelText('Failed before')).toHaveValue('');
	});
});

describe('FailedJobsPage: the list', () => {
	it('WHEN the tab has no failed jobs and no filter is set THEN its empty state shows, and Retry all stays on screen, disabled (FAIL-14)', async () => {
		answerCountsAndRedrive();
		answerDeadLetters(() => []);

		renderPage();

		expect(
			await screen.findByText('No failed jobs for this reason'),
		).toBeInTheDocument();
		expect(
			screen.getByText('Jobs that fail for this reason show up here.'),
		).toBeInTheDocument();
		expect(retryAll()).toHaveAttribute('aria-disabled', 'true');
	});

	it('WHEN every count is 0 and the list is empty THEN the page says there are no failed jobs at all (FAIL-14)', async () => {
		answerCountsAndRedrive({
			counts: () => ({
				TERMINAL_FAILURE: 0,
				ATTEMPTS_EXHAUSTED: 0,
				DELIVERY_ABANDONED: 0,
			}),
		});
		answerDeadLetters(() => []);

		renderPage();

		expect(await screen.findByText('No failed jobs')).toBeInTheDocument();
		expect(
			screen.getByText(
				'Jobs that fail for good show up here, grouped by why they failed.',
			),
		).toBeInTheDocument();
	});

	it('WHEN a filter is set and nothing matches THEN the no-match state offers Clear filters, and the cleared list is read out (FAIL-14)', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters((params) =>
			params.has('type') ? [] : [deadBatch()],
		);
		const { user } = renderPage('?type=CHARGE');

		expect(
			await screen.findByText('No failed jobs match these filters'),
		).toBeInTheDocument();
		const clear = screen.getAllByRole('button', { name: 'Clear filters' });
		expect(clear).toHaveLength(2);

		await user.click(clear[1]);

		await screen.findByRole('table', { name: 'Failed jobs' });
		expect(searches.at(-1)).toBe('?errorCode=TERMINAL_FAILURE');
		expect(screen.getByText('1 failed job shown.')).toHaveAttribute(
			'role',
			'status',
		);
	});

	it('WHEN the list fails THEN the error shows with its reference and Retry, and Retry all is disabled', async () => {
		answerCountsAndRedrive();
		let failing = true;
		answerDeadLetters(() =>
			failing
				? fail(500, 'INTERNAL_ERROR', 'Internal server error')
				: [deadBatch()],
		);
		const { user } = renderPage();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(/Reference: /);
		expect(retryAll()).toHaveAttribute('aria-disabled', 'true');

		failing = false;
		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		expect(
			await screen.findByRole('table', { name: 'Failed jobs' }),
		).toBeInTheDocument();
		expect(retryAll()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the list answers 429 with Retry-After THEN the wait counts down and Retry does nothing until it ends (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		answerCountsAndRedrive();
		const searches = answerDeadLetters(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '15' },
			}),
		);
		renderPage();

		const alert = await screen.findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 15 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		const before = searches.length;
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(15_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(searches).toHaveLength(before);
	});

	it('WHEN Load more is pressed while the list is being asked again, as all through Retry all THEN it is busy and asks the next page once, after the list is in', async () => {
		answerCountsAndRedrive();
		let release: () => void = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		let firstPages = 0;
		const searches: string[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`,
				async ({ request }) => {
					const url = new URL(request.url);
					searches.push(url.search);
					if (!url.searchParams.has('cursor') && ++firstPages > 1) await held;
					return ok(page([deadBatch()], 'c1'));
				},
			),
		);
		const { user, store } = renderPage();
		await screen.findByRole('table', { name: 'Failed jobs' });

		act(() => {
			store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		});
		await waitFor(() => expect(searches).toHaveLength(2));
		const loadMore = screen.getByRole('button', { name: 'Load more' });
		await waitFor(() => expect(loadMore).toHaveAttribute('aria-busy', 'true'));
		await user.click(loadMore);
		await user.click(loadMore);
		const cursors = () =>
			searches.filter((search) => search.includes('cursor'));
		expect(cursors()).toHaveLength(0);

		release();

		await waitFor(() => expect(cursors()).toHaveLength(1));
		await act(settle);
		expect(cursors()).toHaveLength(1);
	});

	it('WHEN more rows remain and Load more is pressed THEN the next page is asked with the same filters, oldest first kept (FAIL-01)', async () => {
		answerCountsAndRedrive();
		const [older, newer] = [deadBatch(), deadBatch()];
		const searches = answerDeadLetters((params) =>
			params.has('cursor') ? [newer] : { items: [older], next: 'c1' },
		);
		const { user } = renderPage('?type=ai.enrich');
		await screen.findByRole('table', { name: 'Failed jobs' });

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(() => expect(searches).toHaveLength(2));
		expect(searches[1]).toBe(
			'?errorCode=TERMINAL_FAILURE&type=ai.enrich&cursor=c1',
		);
		await waitFor(() =>
			expect(
				within(screen.getByRole('table')).getAllByRole('row'),
			).toHaveLength(3),
		);
		expect(rowOf(older).compareDocumentPosition(rowOf(newer))).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
	});
});

describe('FailedJobsPage: retrying', () => {
	it('WHEN an import row belongs to a pipeline THEN its Retry and Start over warn first, with a link to a new import; an import alone and a batch retry at once (JOB-19, FAIL-05, FAIL-06)', async () => {
		const piped = deadImport({ pipelineId: PIPELINE_ID });
		const alone = deadImport();
		const batch = deadBatch({ error: jobError('TERMINAL_FAILURE') });
		const retried: string[] = [];
		for (const subject of [piped, alone, batch]) {
			server.use(
				http.post(`${apiUrl}${API_ROUTES.JOBS.RETRY(subject.id)}`, () => {
					retried.push(subject.id);
					return ok(
						{ ...subject, status: 'QUEUED', error: null },
						{ status: 202 },
					);
				}),
			);
		}
		answerCountsAndRedrive();
		answerDeadLetters(() => [piped, alone, batch]);
		const { user } = renderPage();
		await screen.findByRole('table', { name: 'Failed jobs' });

		for (const action of ['Retry', 'Start over'] as const) {
			await user.click(
				within(rowOf(piped)).getByRole('button', {
					name: new RegExp(`^${action} the `),
				}),
			);
			const dialog = await screen.findByRole('dialog');
			expect(dialog).toHaveTextContent(
				"If this import's pipeline failed, retrying saves the products but starts no batches. Start a new import instead.",
			);
			expect(
				within(dialog).getByRole('link', { name: 'Start a new import' }),
			).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
			await user.click(within(dialog).getByRole('button', { name: 'Back' }));
			await waitFor(() =>
				expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
			);
		}
		expect(retried).toHaveLength(0);

		await user.click(
			within(rowOf(alone)).getByRole('button', { name: /^Retry the / }),
		);
		await waitFor(() => expect(retried).toStrictEqual([alone.id]));
		await user.click(
			within(rowOf(batch)).getByRole('button', { name: /^Retry the / }),
		);
		await waitFor(() => expect(retried).toStrictEqual([alone.id, batch.id]));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it("WHEN Retry all is clicked with ?type=image.process&from=… on a tab THEN the counts are read afresh with the type and the from, then the window ending at Relay's settledBefore, whose count of the tab's reason the dialog asks about, and nothing is POSTed (FAIL-07)", async () => {
		const { countReads, posts } = answerCountsAndRedrive({
			counts: (params) => ({
				...COUNTS,
				DELIVERY_ABANDONED: isWindowRead(params) ? 2 : 5,
			}),
		});
		answerDeadLetters();
		const { user } = renderPage(
			`?errorCode=DELIVERY_ABANDONED&type=image.process&from=${encodeURIComponent(FROM)}`,
		);
		await screen.findByRole('table', { name: 'Failed jobs' });
		await waitFor(() => expect(countReads).toHaveLength(1));

		await user.click(retryAll());

		expect(await screen.findByRole('dialog')).toHaveAccessibleName(
			'Retry 2 failed jobs?',
		);
		expect(
			countReads.map((params) => Object.fromEntries(params)),
		).toStrictEqual([
			{ type: 'image.process', deadLetteredFrom: FROM },
			{ type: 'image.process', deadLetteredFrom: FROM },
			{
				type: 'image.process',
				deadLetteredFrom: FROM,
				deadLetteredTo: SETTLED_BEFORE,
			},
		]);
		expect(posts).toHaveLength(0);
	});

	it("WHEN Retry all's read of the counts fails on the server THEN one message shows, the counts' alert, with no toast, and Retry all is offered again", async () => {
		const error = vi.spyOn(toast, 'error');
		let failing = false;
		const { countReads, posts } = answerCountsAndRedrive({
			counts: () =>
				failing
					? () => fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: COUNTS,
		});
		answerDeadLetters();
		const { user } = renderPage();
		await countsShown();
		await screen.findByRole('table', { name: 'Failed jobs' });
		failing = true;

		await user.click(retryAll());

		expect(await screen.findByRole('alert')).toHaveTextContent(
			/^Couldn't load the counts\. /,
		);
		await waitFor(() =>
			expect(retryAll()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(error).not.toHaveBeenCalled();
		expect(countReads).toHaveLength(2);
		expect(posts).toHaveLength(0);
	});

	it("WHEN Retry all's read of the counts is rate limited THEN one wait shows, by Refresh counts, and Retry all waits it out too, with no toast", async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const error = vi.spyOn(toast, 'error');
		let limited = false;
		answerCountsAndRedrive({
			counts: () => (limited ? rateLimited(20) : COUNTS),
		});
		answerDeadLetters();
		const { user } = renderPage();
		await countsShown();
		await screen.findByRole('table', { name: 'Failed jobs' });
		limited = true;

		await user.click(retryAll());

		expect(await screen.findByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 20 s.',
		);
		expect(screen.getAllByRole('timer')).toHaveLength(1);
		await waitFor(() =>
			expect(retryAll()).toHaveAttribute('aria-disabled', 'true'),
		);
		expect(refreshCounts()).toHaveAttribute('aria-disabled', 'true');
		expect(error).not.toHaveBeenCalled();
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(20_000));

		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(retryAll()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHILE a Retry all loop runs THEN the tabs, the filters and Refresh counts are disabled; WHEN it ends THEN they are enabled and the tabs count what is left', async () => {
		const held = deferred();
		let left = COUNTS.ATTEMPTS_EXHAUSTED;
		const { posts } = answerCountsAndRedrive({
			counts: () => ({ ...COUNTS, ATTEMPTS_EXHAUSTED: left }),
			loop: [
				async () => {
					await held.promise;
					left = 700;
					return ok({ redriven: 500, remaining: 700 }, { status: 202 });
				},
				() => {
					left = 0;
					return ok({ redriven: 700, remaining: 0 }, { status: 202 });
				},
			],
		});
		answerDeadLetters();
		const { user } = renderPage(
			`?errorCode=ATTEMPTS_EXHAUSTED&type=ai.enrich&from=${encodeURIComponent(FROM)}`,
		);
		await countsShown();
		await screen.findByRole('table', { name: 'Failed jobs' });

		await user.click(retryAll());
		await user.click(
			within(await screen.findByRole('dialog')).getByRole('button', {
				name: 'Start retrying',
			}),
		);

		await screen.findByRole('button', { name: 'Retrying…' });
		await waitFor(() =>
			expect(refreshCounts()).toHaveAttribute('aria-disabled', 'true'),
		);
		for (const code of Object.keys(TAB) as DeadLetterErrorCode[]) {
			expect(tab(code)).toBeDisabled();
		}
		expect(screen.getByRole('combobox', { name: 'Type' })).toBeDisabled();
		expect(screen.getByLabelText('Failed from')).toBeDisabled();
		expect(screen.getByLabelText('Failed before')).toBeDisabled();
		expect(
			screen.getByRole('button', { name: 'Clear filters' }),
		).toBeDisabled();
		expect(refreshCounts()).toHaveAttribute('aria-disabled', 'true');

		held.resolve();

		expect(
			await screen.findByText('Retried 1,200 failed jobs.'),
		).toBeInTheDocument();
		await waitFor(() => expect(tab('TERMINAL_FAILURE')).toBeEnabled());
		expect(screen.getByRole('combobox', { name: 'Type' })).toBeEnabled();
		expect(screen.getByLabelText('Failed from')).toBeEnabled();
		expect(
			await screen.findByRole('tab', { name: `${TAB.ATTEMPTS_EXHAUSTED} 0` }),
		).toBeInTheDocument();
		await waitFor(() =>
			expect(refreshCounts()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(posts).toHaveLength(2);
	});

	it('WHEN a Retry all loop empties the list THEN Retry all stays on screen, disabled, with its result', async () => {
		let redriven = false;
		answerCountsAndRedrive({
			loop: [
				() => {
					redriven = true;
					return ok({ redriven: 1, remaining: 0 }, { status: 202 });
				},
			],
		});
		answerDeadLetters(() => (redriven ? [] : [deadBatch()]));
		const { user } = renderPage();
		await screen.findByRole('table', { name: 'Failed jobs' });

		await user.click(retryAll());
		await user.click(
			within(await screen.findByRole('dialog')).getByRole('button', {
				name: 'Start retrying',
			}),
		);

		expect(
			await screen.findByText('No failed jobs for this reason'),
		).toBeInTheDocument();
		expect(screen.getByText('Retried 1 failed job.')).toBeInTheDocument();
		expect(retryAll()).toHaveAttribute('aria-disabled', 'true');
	});
});

describe('FailedJobsPage: test job types', () => {
	async function typeOptions(user: UserEvent): Promise<(string | null)[]> {
		await user.click(screen.getByRole('combobox', { name: 'Type' }));
		const listbox = await screen.findByRole('listbox');
		const options = within(listbox)
			.getAllByRole('option')
			.map((option) => option.textContent);
		await user.keyboard('{Escape}');
		return options;
	}

	it('WHEN test job types are on THEN the Type filter offers Mock job and Charge, and ?type=MOCK is sent', async () => {
		answerCountsAndRedrive();
		const searches = answerDeadLetters();
		const { user } = renderPage('?type=MOCK');

		await screen.findByRole('table', { name: 'Failed jobs' });
		expect(searches).toStrictEqual(['?errorCode=TERMINAL_FAILURE&type=MOCK']);
		expect(await typeOptions(user)).toStrictEqual([
			'Any type',
			'Mock job',
			'Charge',
			'Import',
			'Images',
			'AI enrichment',
			'Summary',
		]);
	});

	it('WHEN test job types are off and the Type filter opens THEN it offers Any type and the four product types, with no Mock job or Charge', async () => {
		flags.testJobTypes = false;
		answerCountsAndRedrive();
		answerDeadLetters();
		const { user } = renderPage();

		await screen.findByRole('table', { name: 'Failed jobs' });
		expect(await typeOptions(user)).toStrictEqual([
			'Any type',
			'Import',
			'Images',
			'AI enrichment',
			'Summary',
		]);
	});

	it.each(['?type=MOCK', '?type=CHARGE'])(
		'WHEN test job types are off and the URL holds %s THEN nothing is sent for it and the Type filter reads Any type',
		async (search) => {
			flags.testJobTypes = false;
			answerCountsAndRedrive();
			const searches = answerDeadLetters();

			renderPage(search);

			await screen.findByRole('table', { name: 'Failed jobs' });
			expect(searches).toStrictEqual(['?errorCode=TERMINAL_FAILURE']);
			expect(screen.getByRole('combobox', { name: 'Type' })).toHaveTextContent(
				'Any type',
			);
		},
	);

	it('WHEN test job types are off THEN failed mock jobs and charges still show by their type', async () => {
		flags.testJobTypes = false;
		answerCountsAndRedrive();
		answerDeadLetters(() => [
			job({
				type: 'MOCK',
				status: 'DEAD_LETTERED',
				error: jobError('TERMINAL_FAILURE'),
			}),
			job({
				type: 'CHARGE',
				status: 'DEAD_LETTERED',
				error: jobError('TERMINAL_FAILURE'),
			}),
		]);

		renderPage();

		expect(
			await screen.findByRole('link', { name: /^Mock job ?,/ }),
		).toBeInTheDocument();
		expect(
			screen.getByRole('link', { name: /^Charge ?,/ }),
		).toBeInTheDocument();
	});
});
