import { Activity, StrictMode } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import { type DeadLetterCounts, jobApi } from '@/entities/job';

import {
	apiUrl,
	expectOffContractAnswer,
	fail,
	ok,
	server,
} from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import { toast } from '@/shared/ui';

import { deferred, settle, waitForCountdown } from '@/__tests__/async';
import { deadLetterCounts } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import type { RedriveFilter } from '../model';
import { RedriveButton } from './redrive-button';

const NOW = '2026-12-07T10:00:00.000Z';

// Relay's settledBefore, 8 s before its own clock: the end every Retry all is fixed to.
const SETTLED_BEFORE = '2026-12-07T09:59:52.000Z';

const TAB: RedriveFilter = { errorCode: 'ATTEMPTS_EXHAUSTED' };

type RedriveBody = Record<string, unknown>;

type Respond = () => Response | Promise<Response>;

type LoopAnswer = { redriven: number; remaining: number } | Respond;

type CountsAnswer = DeadLetterCounts | Respond;

// One of every reason unless a test says otherwise, so the window gets counted.
const SOME_OF_EACH = deadLetterCounts(
	{ TERMINAL_FAILURE: 1, ATTEMPTS_EXHAUSTED: 1, DELIVERY_ABANDONED: 1 },
	SETTLED_BEFORE,
);

const ofEveryReason = (count: number): DeadLetterCounts =>
	deadLetterCounts(
		{
			TERMINAL_FAILURE: count,
			ATTEMPTS_EXHAUSTED: count,
			DELIVERY_ABANDONED: count,
		},
		SETTLED_BEFORE,
	);

// A read ending at an answered settledBefore counts the fixed window; any other, the filter.
function answerRedrive(
	windowCount: number | Respond,
	loop: LoopAnswer[] = [],
	counts: CountsAnswer = SOME_OF_EACH,
) {
	const countReads: URLSearchParams[] = [];
	const windowReads: URLSearchParams[] = [];
	const loops: RedriveBody[] = [];
	const searches: string[] = [];
	const order: Array<'counts' | 'window' | 'loop'> = [];
	const settled = new Set<string>();

	server.use(
		http.get(
			`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`,
			async ({ request }) => {
				const params = new URL(request.url).searchParams;
				const end = params.get('deadLetteredTo');
				if (end !== null && settled.has(end)) {
					windowReads.push(params);
					order.push('window');
					return typeof windowCount === 'function'
						? windowCount()
						: ok(ofEveryReason(windowCount));
				}
				countReads.push(params);
				order.push('counts');
				const response =
					typeof counts === 'function' ? await counts() : ok(counts);
				const body = (await response.clone().json()) as {
					data?: { settledBefore?: string };
				};
				if (body.data?.settledBefore) settled.add(body.data.settledBefore);
				return response;
			},
		),
		http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, async ({ request }) => {
			searches.push(new URL(request.url).search);
			loops.push((await request.json()) as RedriveBody);
			order.push('loop');
			const answer = loop[loops.length - 1];
			if (answer === undefined) {
				return fail(500, 'INTERNAL_ERROR', 'No answer scripted for this call');
			}
			return typeof answer === 'function'
				? answer()
				: ok(answer, { status: 202 });
		}),
	);
	return { countReads, windowReads, loops, searches, order };
}

const heldWindowCount =
	(held: Promise<void>, count: number): Respond =>
	async () => {
		await held;
		return ok(ofEveryReason(count));
	};

const rateLimited = (seconds: number) => () =>
	fail(429, 'TOO_MANY_REQUESTS', 'ThrottlerException: Too Many Requests', {
		headers: { 'Retry-After': String(seconds) },
	});

async function openConfirm(user: ReturnType<typeof userEvent.setup>) {
	await user.click(screen.getByRole('button', { name: 'Retry all' }));
	return screen.findByRole('dialog');
}

async function confirmAll(user: ReturnType<typeof userEvent.setup>) {
	await openConfirm(user);
	await user.click(screen.getByRole('button', { name: 'Start retrying' }));
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('RedriveButton: the counts and the confirm', () => {
	it('WHEN Retry all is clicked THEN the counts are read, then the window ending at Relay\'s settledBefore, nothing is POSTed, and the dialog asks "Retry 1,200 failed jobs?", described by what a retry does (FAIL-07)', async () => {
		const user = userEvent.setup();
		const { countReads, windowReads, searches, order } = answerRedrive(1200);
		renderWithProviders(<RedriveButton filter={TAB} />);

		const dialog = await openConfirm(user);

		expect(order).toStrictEqual(['counts', 'window']);
		expect(countReads.map((params) => params.toString())).toStrictEqual(['']);
		expect(
			windowReads.map((params) => Object.fromEntries(params)),
		).toStrictEqual([{ deadLetteredTo: SETTLED_BEFORE }]);
		expect(dialog).toHaveAccessibleName('Retry 1,200 failed jobs?');
		expect(dialog).toHaveAccessibleDescription(
			"Each job resumes where it stopped. Jobs that fail from now on aren't included, and retried pipeline batches count against your limits, so some may have to wait for running jobs to finish.",
		);
		expect(searches).toHaveLength(0);
	});

	it('WHEN exactly one job matches THEN the dialog asks "Retry 1 failed job?"', async () => {
		const user = userEvent.setup();
		answerRedrive(1);
		renderWithProviders(<RedriveButton filter={TAB} />);

		expect(await openConfirm(user)).toHaveAccessibleName('Retry 1 failed job?');
	});

	it("WHEN the window holds none of the tab's reason THEN no dialog opens, nothing is POSTed, and it says so", async () => {
		const user = userEvent.setup();
		const { windowReads, loops } = answerRedrive(0);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'No failed jobs match these filters.',
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(windowReads).toHaveLength(1);
		expect(loops).toHaveLength(0);
	});

	it.each([
		['in the future', '2026-12-07T11:00:00.000Z'],
		["after Relay's settledBefore", '2026-12-07T09:59:55.000Z'],
		["at Relay's settledBefore", SETTLED_BEFORE],
	])(
		'WHEN the filter starts %s THEN the window is not counted and it says nothing matches',
		async (_case, deadLetteredFrom) => {
			const user = userEvent.setup();
			const { windowReads, countReads } = answerRedrive(5);
			renderWithProviders(
				<RedriveButton filter={{ ...TAB, deadLetteredFrom }} />,
			);

			await user.click(screen.getByRole('button', { name: 'Retry all' }));

			expect(await screen.findByRole('status')).toHaveTextContent(
				'No failed jobs match these filters.',
			);
			expect(countReads).toHaveLength(1);
			expect(windowReads).toHaveLength(0);
		},
	);

	it("WHEN the counts say the tab's reason has no failed jobs THEN the window is not counted and it says nothing matches", async () => {
		const user = userEvent.setup();
		const { windowReads, countReads } = answerRedrive(
			5,
			[],
			deadLetterCounts({ TERMINAL_FAILURE: 4 }, SETTLED_BEFORE),
		);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'No failed jobs match these filters.',
		);
		expect(countReads).toHaveLength(1);
		expect(windowReads).toHaveLength(0);
	});

	it('WHEN the counts are already cached THEN Retry all still reads them afresh and fixes the end at the fresh settledBefore', async () => {
		const user = userEvent.setup();
		const fresh = '2026-12-07T09:59:58.000Z';
		let reads = 0;
		const { windowReads } = answerRedrive(3, [], () => {
			reads += 1;
			return ok(
				deadLetterCounts(
					{ ATTEMPTS_EXHAUSTED: 3 },
					reads === 1 ? '2026-12-07T09:50:00.000Z' : fresh,
				),
			);
		});
		const store = makeStore();
		await store.dispatch(jobApi.endpoints.getDeadLetterCounts.initiate({}));
		renderWithProviders(<RedriveButton filter={TAB} />, { store });

		await openConfirm(user);

		expect(reads).toBe(2);
		expect(
			windowReads.map((params) => params.get('deadLetteredTo')),
		).toStrictEqual([fresh]);
	});

	it("WHEN the browser's clock is an hour ahead of Relay's THEN the window's count and the loop still end at Relay's settledBefore", async () => {
		vi.setSystemTime(new Date('2026-12-07T11:00:00.000Z'));
		const user = userEvent.setup();
		const { windowReads, loops } = answerRedrive(2, [
			{ redriven: 2, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);
		await screen.findByText('Retried 2 failed jobs.');

		expect([
			...windowReads.map((params) => params.get('deadLetteredTo')),
			...loops.map((body) => body.deadLetteredTo),
		]).toStrictEqual([SETTLED_BEFORE, SETTLED_BEFORE]);
	});

	it('WHEN the filter has a type and a window THEN the counts read carries the three, never the errorCode', async () => {
		const user = userEvent.setup();
		const { countReads } = answerRedrive(3);
		const filter: RedriveFilter = {
			...TAB,
			type: 'image.process',
			deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
			deadLetteredTo: '2026-12-02T00:00:00.000+02:00',
		};
		renderWithProviders(<RedriveButton filter={filter} />);

		await openConfirm(user);

		expect(Object.fromEntries(countReads[0])).toStrictEqual({
			type: 'image.process',
			deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
			deadLetteredTo: '2026-12-02T00:00:00.000+02:00',
		});
	});

	it('WHEN the counts read fails on the server THEN it is toasted with its reference, nothing more is sent, and Retry all is offered again', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { windowReads, loops } = answerRedrive(3, [], () =>
			fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				expect.stringMatching(/^Something went wrong\. Reference: /),
			),
		);
		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
			'aria-disabled',
			'false',
		);
		expect(windowReads).toHaveLength(0);
		expect(loops).toHaveLength(0);
	});

	it("WHEN the dead letters change while the window is counted, as when jobs keep failing THEN the dialog still opens with the window's count", async () => {
		const user = userEvent.setup();
		const held = deferred();
		const { windowReads } = answerRedrive(heldWindowCount(held.promise, 3));
		const store = makeStore();
		renderWithProviders(<RedriveButton filter={TAB} />, { store });

		await user.click(screen.getByRole('button', { name: 'Retry all' }));
		await waitFor(() => expect(windowReads).toHaveLength(1));
		act(() => {
			store.dispatch(
				jobApi.util.invalidateTags([{ type: 'Job', id: 'DEAD_LETTERS' }]),
			);
		});
		held.resolve();

		expect(await screen.findByRole('dialog')).toHaveAccessibleName(
			'Retry 3 failed jobs?',
		);
	});

	it('WHEN checking throws, as on counts without byErrorCode THEN it is toasted and Retry all is offered again, never left on Checking…', async () => {
		expectOffContractAnswer('counts without byErrorCode, so checking throws');
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		answerRedrive(3, [], () => ok({ total: 3, settledBefore: SETTLED_BEFORE }));
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				'Something went wrong. Please try again.',
			),
		);
		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
			'aria-disabled',
			'false',
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it("WHEN the counts are on screen and Retry all's read of them fails THEN it leaves the failure to them: no toast, and Retry all is offered again", async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { windowReads } = answerRedrive(3, [], () =>
			fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		);
		renderWithProviders(<RedriveButton filter={TAB} countsOnScreen />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
				'aria-disabled',
				'false',
			),
		);
		await act(settle);
		expect(error).not.toHaveBeenCalled();
		expect(windowReads).toHaveLength(0);
	});

	it("WHEN the counts are on screen and the window's count fails THEN it is toasted all the same: no counts on screen show that read", async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		answerRedrive(() => fail(500, 'INTERNAL_ERROR', 'Internal server error'));
		renderWithProviders(<RedriveButton filter={TAB} countsOnScreen />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				expect.stringMatching(/^Something went wrong\. Reference: /),
			),
		);
	});

	it('WHEN Back is clicked in the dialog THEN nothing is retried and Retry all is offered again', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive(3);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await openConfirm(user);
		await user.click(screen.getByRole('button', { name: 'Back' }));
		await settle();

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Retry all' })).toBeEnabled();
		expect(loops).toHaveLength(0);
	});

	it('WHEN Retry all is double-clicked THEN the counts and the window are read once each, and the button reads Checking… while they are', async () => {
		const user = userEvent.setup();
		const held = deferred();
		const { countReads, windowReads } = answerRedrive(
			heldWindowCount(held.promise, 3),
		);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.dblClick(screen.getByRole('button', { name: 'Retry all' }));

		const checking = screen.getByRole('button', { name: 'Checking…' });
		expect(checking).toHaveAttribute('aria-disabled', 'true');
		expect(checking).toHaveAttribute('aria-busy', 'true');
		held.resolve();
		await screen.findByRole('dialog');
		expect([countReads.length, windowReads.length]).toStrictEqual([1, 1]);
	});

	it('WHEN Retry all is double-clicked and the counts answer at once THEN the window is counted once and one dialog stays open', async () => {
		const user = userEvent.setup();
		const { windowReads } = answerRedrive(3);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.dblClick(screen.getByRole('button', { name: 'Retry all' }));
		await settle();

		expect(screen.getAllByRole('dialog')).toHaveLength(1);
		expect(screen.getByRole('dialog')).toHaveAccessibleName(
			'Retry 3 failed jobs?',
		);
		expect(windowReads).toHaveLength(1);
	});

	it('WHEN the page passes disabled THEN Retry all is aria-disabled and a press sends nothing', async () => {
		const user = userEvent.setup();
		const { countReads } = answerRedrive(3);
		renderWithProviders(<RedriveButton filter={TAB} disabled />);
		const retryAll = screen.getByRole('button', { name: 'Retry all' });

		await user.click(retryAll);
		await settle();

		expect(retryAll).toHaveAttribute('aria-disabled', 'true');
		expect(retryAll).toHaveFocus();
		expect(countReads).toHaveLength(0);
	});

	it('WHEN the page disables Retry all while it holds focus, as when a run empties the list THEN it keeps focus', async () => {
		const user = userEvent.setup();
		answerRedrive(1, [{ redriven: 1, remaining: 0 }]);
		const { rerender } = renderWithProviders(<RedriveButton filter={TAB} />);
		await confirmAll(user);
		await screen.findByText('Retried 1 failed job.');
		const retryAll = screen.getByRole('button', { name: 'Retry all' });
		await waitFor(() => expect(retryAll).toHaveFocus());

		rerender(<RedriveButton filter={TAB} disabled />);

		expect(retryAll).not.toBeDisabled();
		expect(retryAll).toHaveAttribute('aria-disabled', 'true');
		expect(retryAll).toHaveFocus();
	});

	it.each([
		[
			'Escape',
			(user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}'),
		],
		[
			'Back',
			(user: ReturnType<typeof userEvent.setup>) =>
				user.click(screen.getByRole('button', { name: 'Back' })),
		],
	])(
		'WHEN the dialog is closed with %s THEN focus is back on Retry all',
		async (_how, close) => {
			const user = userEvent.setup();
			answerRedrive(3);
			renderWithProviders(<RedriveButton filter={TAB} />);
			screen.getByRole('button', { name: 'Retry all' }).focus();

			await user.keyboard('{Enter}');
			await screen.findByRole('dialog');
			await close(user);

			await waitFor(() =>
				expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
			);
			expect(screen.getByRole('button', { name: 'Retry all' })).toHaveFocus();
		},
	);

	it('WHEN the filter changes while the dialog is open THEN the dialog closes and nothing is retried', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive(3);
		const { rerender } = renderWithProviders(<RedriveButton filter={TAB} />);
		await openConfirm(user);

		rerender(<RedriveButton filter={{ errorCode: 'TERMINAL_FAILURE' }} />);

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(screen.getByRole('button', { name: 'Retry all' })).toBeEnabled();
		expect(loops).toHaveLength(0);
	});
});

describe('RedriveButton: the loop', () => {
	it('WHEN confirmed THEN it loops to remaining 0 in three calls of limit 500, each with the counted window, and says how many were retried (FAIL-07, FAIL-10, FAIL-15, FAIL-17)', async () => {
		const user = userEvent.setup();
		const { loops, searches } = answerRedrive(1200, [
			{ redriven: 500, remaining: 700 },
			{ redriven: 500, remaining: 200 },
			{ redriven: 200, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Retried 1,200 failed jobs.',
		);
		expect(loops).toStrictEqual(
			Array.from({ length: 3 }, () => ({
				errorCode: 'ATTEMPTS_EXHAUSTED',
				deadLetteredTo: SETTLED_BEFORE,
				limit: 500,
			})),
		);
		expect(searches).toStrictEqual(['', '', '']);
		expect(screen.getByRole('button', { name: 'Retry all' })).toBeEnabled();
	});

	it('WHEN a call re-drives nothing while jobs remain THEN the loop stops there with the caps-full copy (FAIL-08)', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive(800, [
			{ redriven: 500, remaining: 300 },
			{ redriven: 0, remaining: 300 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Retried 500 failed jobs. 300 more can be retried once running jobs finish.',
		);
		await settle();
		expect(loops).toHaveLength(2);
	});

	it('WHEN the first call re-drives nothing THEN only the caps-full copy shows (FAIL-08)', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive(40, [{ redriven: 0, remaining: 40 }]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);

		expect(await screen.findByRole('status')).toHaveTextContent(
			/^40 more can be retried once running jobs finish\.$/,
		);
		expect(loops).toHaveLength(1);
	});

	it('WHILE the loop runs THEN the button reads Retrying… and can\'t be pressed, and "Retried 500 so far" shows outside the status, which reads Retrying… until the outcome (FAIL-15)', async () => {
		const user = userEvent.setup();
		const held = deferred();
		answerRedrive(600, [
			{ redriven: 500, remaining: 100 },
			async () => {
				await held.promise;
				return ok({ redriven: 100, remaining: 0 }, { status: 202 });
			},
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);

		const progress = await screen.findByText('Retried 500 so far');
		expect(progress.closest('[role="status"], [aria-live]')).toBeNull();
		const status = screen.getByRole('status');
		expect(status).toHaveTextContent(/^Retrying…$/);
		const running = screen.getByRole('button', { name: 'Retrying…' });
		expect(running).toHaveAttribute('aria-disabled', 'true');
		expect(running).toHaveAttribute('aria-busy', 'true');
		held.resolve();
		expect(await screen.findByText('Retried 600 failed jobs.')).toBe(status);
		expect(screen.queryByText('Retried 500 so far')).not.toBeInTheDocument();
	});

	it('WHEN Retry all is pressed and confirmed THEN it keeps focus while it reads Checking…, and focus goes back to it while it reads Retrying…', async () => {
		const user = userEvent.setup();
		const counted = deferred();
		const looped = deferred();
		answerRedrive(heldWindowCount(counted.promise, 600), [
			async () => {
				await looped.promise;
				return ok({ redriven: 600, remaining: 0 }, { status: 202 });
			},
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));
		const checking = screen.getByRole('button', { name: 'Checking…' });
		expect(checking).toBeEnabled();
		expect(checking).toHaveFocus();
		counted.resolve();
		await user.click(
			await screen.findByRole('button', { name: 'Start retrying' }),
		);

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Retrying…' })).toHaveFocus(),
		);
		looped.resolve();
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Retry all' })).toHaveFocus(),
		);
	});

	it('WHEN the confirm is double-clicked THEN one loop runs', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive(2, [{ redriven: 2, remaining: 0 }]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await openConfirm(user);
		await user.dblClick(screen.getByRole('button', { name: 'Start retrying' }));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Retried 2 failed jobs.',
		);
		await settle();
		expect(loops).toHaveLength(1);
	});

	it("WHEN the filter has type 'image.process' and a deadLetteredFrom THEN the window's count and every loop body carry both (FAIL-07, DC14)", async () => {
		const user = userEvent.setup();
		const filter: RedriveFilter = {
			type: 'image.process',
			errorCode: 'DELIVERY_ABANDONED',
			deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
		};
		const { windowReads, loops } = answerRedrive(700, [
			{ redriven: 500, remaining: 200 },
			{ redriven: 200, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={filter} />);

		await confirmAll(user);
		await screen.findByText('Retried 700 failed jobs.');

		const fixed = { ...filter, deadLetteredTo: SETTLED_BEFORE };
		expect(
			windowReads.map((params) => Object.fromEntries(params)),
		).toStrictEqual([
			{
				type: 'image.process',
				deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
				deadLetteredTo: SETTLED_BEFORE,
			},
		]);
		expect(loops).toStrictEqual([
			{ ...fixed, limit: 500 },
			{ ...fixed, limit: 500 },
		]);
	});

	it("WHEN the user's end is later than Relay's settledBefore THEN the window's count and every body end at settledBefore instead (FAIL-16)", async () => {
		const user = userEvent.setup();
		const { windowReads, loops } = answerRedrive(3, [
			{ redriven: 3, remaining: 0 },
		]);
		renderWithProviders(
			<RedriveButton
				filter={{ ...TAB, deadLetteredTo: '2026-12-08T00:00:00.000+02:00' }}
			/>,
		);

		await confirmAll(user);
		await screen.findByText('Retried 3 failed jobs.');

		expect([
			...windowReads.map((params) => params.get('deadLetteredTo')),
			...loops.map((body) => body.deadLetteredTo),
		]).toStrictEqual([SETTLED_BEFORE, SETTLED_BEFORE]);
	});

	it("WHEN the user's end is earlier than Relay's settledBefore THEN the one counts read is the window's, and every body carries the user's end unchanged (FAIL-16)", async () => {
		const user = userEvent.setup();
		const deadLetteredTo = '2026-12-06T18:30:00.000+02:00';
		const { countReads, windowReads, loops } = answerRedrive(3, [
			{ redriven: 3, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={{ ...TAB, deadLetteredTo }} />);

		expect(await openConfirm(user)).toHaveAccessibleName('Retry 1 failed job?');
		await user.click(screen.getByRole('button', { name: 'Start retrying' }));
		await screen.findByText('Retried 3 failed jobs.');

		expect([countReads.length, windowReads.length]).toStrictEqual([1, 0]);
		expect(loops.map((body) => body.deadLetteredTo)).toStrictEqual([
			deadLetteredTo,
		]);
	});

	it('WHEN a re-drive is sent THEN its body carries the errorCode and a deadLetteredTo, so it always has a filter (FAIL-09)', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive(1000, [
			{ redriven: 500, remaining: 500 },
			{ redriven: 500, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);
		await screen.findByText('Retried 1,000 failed jobs.');

		expect(loops).toHaveLength(2);
		for (const body of loops) {
			expect(body).toMatchObject({
				errorCode: 'ATTEMPTS_EXHAUSTED',
				deadLetteredTo: expect.any(String),
			});
		}
	});

	it('WHEN a call gets no answer THEN the loop stops with the count, sends nothing more, and Resume carries on', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { loops } = answerRedrive(900, [
			{ redriven: 500, remaining: 400 },
			() => HttpResponse.error(),
			{ redriven: 400, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Stopped. Retried 500 so far.',
		);
		await settle();
		expect(loops).toHaveLength(2);
		expect(error).toHaveBeenCalledExactlyOnceWith(
			"Can't reach Relay. Check your connection.",
			expect.anything(),
		);

		await user.click(screen.getByRole('button', { name: 'Resume' }));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Retried 900 failed jobs.',
		);
		expect(loops).toHaveLength(3);
		expect(loops[2]).toStrictEqual(loops[0]);
	});

	it('WHEN a call fails on the server THEN the loop stops with the count and the failure is toasted with its reference', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { loops } = answerRedrive(900, [
			{ redriven: 500, remaining: 400 },
			() => fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Stopped. Retried 500 so far.',
		);
		expect(error).toHaveBeenCalledExactlyOnceWith(
			expect.stringMatching(/^Something went wrong\. Reference: /),
		);
		await settle();
		expect(loops).toHaveLength(2);
	});

	it('WHEN the button unmounts mid-loop THEN no further call is sent', async () => {
		const user = userEvent.setup();
		const held = deferred();
		const { loops } = answerRedrive(1500, [
			async () => {
				await held.promise;
				return ok({ redriven: 500, remaining: 1000 }, { status: 202 });
			},
			{ redriven: 500, remaining: 500 },
		]);
		const { unmount } = renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);
		await waitFor(() => expect(loops).toHaveLength(1));
		unmount();
		held.resolve();
		await settle();

		expect(loops).toHaveLength(1);
	});

	it('WHEN Resume is double-clicked and its call fails at once THEN one call is sent, and it is the same button, still focused', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive(900, [
			{ redriven: 500, remaining: 400 },
			() => HttpResponse.error(),
			() => HttpResponse.error(),
			() => HttpResponse.error(),
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);
		await confirmAll(user);
		await screen.findByText('Stopped. Retried 500 so far.');
		const resume = screen.getByRole('button', { name: 'Resume' });

		await user.dblClick(resume);
		await settle();

		expect(loops).toHaveLength(3);
		expect(screen.getByRole('button', { name: 'Resume' })).toBe(resume);
		expect(resume).toHaveFocus();
	});

	it('WHEN the loop stops and Resume is pressed THEN the button keeps focus as it turns Resume, Retrying… and Retry all', async () => {
		const user = userEvent.setup();
		const held = deferred();
		answerRedrive(900, [
			{ redriven: 500, remaining: 400 },
			() => HttpResponse.error(),
			async () => {
				await held.promise;
				return ok({ redriven: 400, remaining: 0 }, { status: 202 });
			},
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);
		await confirmAll(user);

		await screen.findByText('Stopped. Retried 500 so far.');
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Resume' })).toHaveFocus(),
		);

		await user.keyboard('{Enter}');
		expect(screen.getByRole('button', { name: 'Retrying…' })).toHaveFocus();
		held.resolve();

		await screen.findByText('Retried 900 failed jobs.');
		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveFocus();
	});

	it('WHEN the button is hidden mid-loop and shown again THEN the run is stopped with Resume, and the page is not locked', async () => {
		const user = userEvent.setup();
		const onRunningChange = vi.fn();
		const held = deferred();
		const { loops } = answerRedrive(1500, [
			async () => {
				await held.promise;
				return ok({ redriven: 500, remaining: 1000 }, { status: 202 });
			},
			{ redriven: 1000, remaining: 0 },
		]);
		const host = (mode: 'visible' | 'hidden') => (
			<Activity mode={mode}>
				<RedriveButton filter={TAB} onRunningChange={onRunningChange} />
			</Activity>
		);
		const { rerender } = renderWithProviders(host('visible'));
		await confirmAll(user);
		await waitFor(() => expect(loops).toHaveLength(1));

		rerender(host('hidden'));
		held.resolve();
		await settle();
		rerender(host('visible'));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Stopped. Retried 500 so far.',
		);
		expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
		expect(onRunningChange.mock.calls).toStrictEqual([[true], [false]]);
		expect(loops).toHaveLength(1);
	});

	it('WHEN the button is hidden while the window is counted and shown again THEN Retry all is offered again', async () => {
		const user = userEvent.setup();
		const held = deferred();
		answerRedrive(heldWindowCount(held.promise, 3));
		const host = (mode: 'visible' | 'hidden') => (
			<Activity mode={mode}>
				<RedriveButton filter={TAB} />
			</Activity>
		);
		const { rerender } = renderWithProviders(host('visible'));
		await user.click(screen.getByRole('button', { name: 'Retry all' }));
		await screen.findByRole('button', { name: 'Checking…' });

		rerender(host('hidden'));
		held.resolve();
		await settle();
		rerender(host('visible'));

		expect(
			await screen.findByRole('button', { name: 'Retry all' }),
		).toBeEnabled();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('WHEN rendered in Strict Mode THEN the window is counted once and the loop still runs to the end', async () => {
		const user = userEvent.setup();
		const { windowReads, loops } = answerRedrive(1000, [
			{ redriven: 500, remaining: 500 },
			{ redriven: 500, remaining: 0 },
		]);
		renderWithProviders(
			<StrictMode>
				<RedriveButton filter={TAB} />
			</StrictMode>,
		);

		await confirmAll(user);

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Retried 1,000 failed jobs.',
		);
		expect(windowReads).toHaveLength(1);
		expect(loops).toHaveLength(2);
	});
});

describe('RedriveButton: rate limits', () => {
	beforeEach(() => {
		// A second useFakeTimers is ignored while time is already faked.
		vi.useRealTimers();
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		vi.setSystemTime(new Date(NOW));
	});

	it('WHEN a loop call is rate limited THEN it stops, waits Retry-After without sending, and only Resume continues with the same deadLetteredTo (U12, FAIL-11)', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { windowReads, loops } = answerRedrive(1500, [
			{ redriven: 500, remaining: 1000 },
			rateLimited(30),
			{ redriven: 500, remaining: 500 },
			{ redriven: 500, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);

		const timer = await screen.findByRole('timer');
		expect(timer).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(timer).toHaveAttribute('aria-live', 'off');
		const status = screen.getByRole('status');
		const stoppedForWait =
			/^Stopped\. Retried 500 so far\. Too many requests — try again in 30 s\.$/;
		expect(status).toHaveTextContent(stoppedForWait);
		const resume = screen.getByRole('button', { name: 'Resume' });
		expect(resume).toHaveAttribute('aria-disabled', 'true');
		await waitFor(() => expect(resume).toHaveFocus());
		expect(error).not.toHaveBeenCalled();
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(29_000));
		expect(screen.getByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 1 s.',
		);
		expect(status).toHaveTextContent(stoppedForWait);
		expect(screen.getByRole('button', { name: 'Resume' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);

		act(() => vi.advanceTimersByTime(1_000));
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		await settle();
		expect(loops).toHaveLength(2);

		await user.click(screen.getByRole('button', { name: 'Resume' }));

		expect(
			await screen.findByText('Retried 1,500 failed jobs.'),
		).toHaveAttribute('role', 'status');
		expect(loops).toHaveLength(4);
		expect(loops.map((body) => body.deadLetteredTo)).toStrictEqual([
			SETTLED_BEFORE,
			SETTLED_BEFORE,
			SETTLED_BEFORE,
			SETTLED_BEFORE,
		]);
		expect(windowReads).toHaveLength(1);
	});

	it("WHEN the window's count is rate limited THEN the status reads the wait once while the timer counts it down unannounced", async () => {
		const user = userEvent.setup();
		answerRedrive(rateLimited(20));
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		const timer = await screen.findByRole('timer');
		expect(timer).toHaveAttribute('aria-live', 'off');
		const status = screen.getByRole('status');
		expect(status).toHaveTextContent(
			/^Too many requests — try again in 20 s\.$/,
		);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(5_000));
		expect(timer).toHaveTextContent('Too many requests — try again in 15 s.');
		expect(status).toHaveTextContent(
			/^Too many requests — try again in 20 s\.$/,
		);

		act(() => vi.advanceTimersByTime(15_000));
		expect(status).toBeEmptyDOMElement();
	});

	it('WHEN the window\'s count is rate limited without a readable Retry-After THEN it says "try again shortly" and Retry all can be pressed again, with no toast', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { windowReads, loops } = answerRedrive(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'ThrottlerException: Too Many Requests'),
		);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent(
				/^Too many requests — try again shortly\.$/,
			),
		);
		expect(screen.getByRole('status')).toBeVisible();
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
			'aria-disabled',
			'false',
		);
		expect(error).not.toHaveBeenCalled();
		expect(windowReads).toHaveLength(1);
		expect(loops).toHaveLength(0);
	});

	it('WHEN a loop call is rate limited without a readable Retry-After THEN it says it stopped and why, and Resume can be pressed at once', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { loops } = answerRedrive(900, [
			{ redriven: 500, remaining: 400 },
			() =>
				fail(429, 'TOO_MANY_REQUESTS', 'ThrottlerException: Too Many Requests'),
			{ redriven: 400, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent(
				/^Stopped\. Retried 500 so far\. Too many requests — try again shortly\.$/,
			),
		);
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(error).not.toHaveBeenCalled();

		await user.click(screen.getByRole('button', { name: 'Resume' }));

		expect(await screen.findByText('Retried 900 failed jobs.')).toBeVisible();
		expect(loops).toHaveLength(3);
	});

	it("WHEN the window's count is rate limited THEN Retry all is disabled with the wait copy until Retry-After passes, nothing is POSTed, and nothing is toasted (FAIL-11)", async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { windowReads, loops } = answerRedrive(rateLimited(20));
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		expect(await screen.findByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 20 s.',
		);
		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(error).not.toHaveBeenCalled();
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(20_000));

		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
			'aria-disabled',
			'false',
		);
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(windowReads).toHaveLength(1);
		expect(loops).toHaveLength(0);
	});

	it("WHEN the counts are on screen and Retry all's read of them is rate limited THEN no wait shows beside Retry all: the counts show theirs", async () => {
		const user = userEvent.setup();
		const { windowReads } = answerRedrive(3, [], rateLimited(15));
		renderWithProviders(<RedriveButton filter={TAB} countsOnScreen />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
				'aria-disabled',
				'false',
			),
		);
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(screen.getByRole('status')).toBeEmptyDOMElement();
		expect(windowReads).toHaveLength(0);
	});

	it('WHEN the counts read is rate limited THEN the window is not counted, Retry all waits out Retry-After with the wait copy, and nothing is toasted', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { windowReads, countReads } = answerRedrive(3, [], rateLimited(15));
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		expect(await screen.findByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 15 s.',
		);
		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		expect(error).not.toHaveBeenCalled();
		expect(countReads).toHaveLength(1);
		expect(windowReads).toHaveLength(0);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(15_000));

		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
			'aria-disabled',
			'false',
		);
	});
});

describe('RedriveButton: onRunningChange', () => {
	it('WHEN the loop starts THEN onRunningChange(true), not before (the counts and the dialog are no loop), and WHEN it ends THEN (false)', async () => {
		const user = userEvent.setup();
		const onRunningChange = vi.fn();
		const held = deferred();
		answerRedrive(600, [
			async () => {
				await held.promise;
				return ok({ redriven: 500, remaining: 100 }, { status: 202 });
			},
			{ redriven: 100, remaining: 0 },
		]);
		renderWithProviders(
			<RedriveButton filter={TAB} onRunningChange={onRunningChange} />,
		);

		await openConfirm(user);
		expect(onRunningChange).not.toHaveBeenCalled();

		await user.click(screen.getByRole('button', { name: 'Start retrying' }));
		await waitFor(() =>
			expect(onRunningChange).toHaveBeenCalledExactlyOnceWith(true),
		);

		held.resolve();
		await screen.findByText('Retried 600 failed jobs.');
		expect(onRunningChange.mock.calls).toStrictEqual([[true], [false]]);
	});

	it('WHEN the loop stops on a failure and Resume carries it on THEN false at the stop, true again on Resume, false at the end', async () => {
		const user = userEvent.setup();
		const onRunningChange = vi.fn();
		answerRedrive(900, [
			{ redriven: 500, remaining: 400 },
			() => HttpResponse.error(),
			{ redriven: 400, remaining: 0 },
		]);
		renderWithProviders(
			<RedriveButton filter={TAB} onRunningChange={onRunningChange} />,
		);

		await confirmAll(user);
		await screen.findByText('Stopped. Retried 500 so far.');
		expect(onRunningChange.mock.calls).toStrictEqual([[true], [false]]);

		await user.click(screen.getByRole('button', { name: 'Resume' }));
		await screen.findByText('Retried 900 failed jobs.');

		expect(onRunningChange.mock.calls).toStrictEqual([
			[true],
			[false],
			[true],
			[false],
		]);
	});

	it('WHEN the button unmounts mid-loop THEN onRunningChange(false)', async () => {
		const user = userEvent.setup();
		const onRunningChange = vi.fn();
		const held = deferred();
		answerRedrive(1500, [
			async () => {
				await held.promise;
				return ok({ redriven: 500, remaining: 1000 }, { status: 202 });
			},
		]);
		const { unmount } = renderWithProviders(
			<RedriveButton filter={TAB} onRunningChange={onRunningChange} />,
		);
		await confirmAll(user);
		await waitFor(() =>
			expect(onRunningChange).toHaveBeenCalledExactlyOnceWith(true),
		);

		unmount();
		held.resolve();
		await settle();

		expect(onRunningChange.mock.calls).toStrictEqual([[true], [false]]);
	});

	it('WHEN rendered in Strict Mode THEN the loop reports true once and false once', async () => {
		const user = userEvent.setup();
		const onRunningChange = vi.fn();
		answerRedrive(2, [{ redriven: 2, remaining: 0 }]);
		renderWithProviders(
			<StrictMode>
				<RedriveButton filter={TAB} onRunningChange={onRunningChange} />
			</StrictMode>,
		);

		await confirmAll(user);
		await screen.findByText('Retried 2 failed jobs.');

		expect(onRunningChange.mock.calls).toStrictEqual([[true], [false]]);
	});
});
