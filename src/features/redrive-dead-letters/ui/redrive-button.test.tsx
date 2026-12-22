import { Activity, StrictMode } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import { type DeadLetterCounts, jobApi } from '@/entities/job';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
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

type Answer =
	| { redriven: number; remaining: number }
	| (() => Response | Promise<Response>);

type CountsAnswer = DeadLetterCounts | (() => Response | Promise<Response>);

// One dead letter for every reason unless a test says otherwise, so the counts let the dry run go.
const SOME_OF_EACH = deadLetterCounts(
	{ TERMINAL_FAILURE: 1, ATTEMPTS_EXHAUSTED: 1, DELIVERY_ABANDONED: 1 },
	SETTLED_BEFORE,
);

function answerRedrive(
	dryRun: Answer,
	loop: Answer[] = [],
	counts: CountsAnswer = SOME_OF_EACH,
) {
	const dryRuns: RedriveBody[] = [];
	const loops: RedriveBody[] = [];
	const searches: string[] = [];
	const countReads: URLSearchParams[] = [];
	const order: Array<'counts' | 'dry run' | 'loop'> = [];
	const respond = (answer: Answer | undefined) => {
		if (answer === undefined) {
			return fail(500, 'INTERNAL_ERROR', 'No answer scripted for this call');
		}
		return typeof answer === 'function'
			? answer()
			: ok(answer, { status: 202 });
	};

	server.use(
		http.get(
			`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`,
			({ request }) => {
				countReads.push(new URL(request.url).searchParams);
				order.push('counts');
				return typeof counts === 'function' ? counts() : ok(counts);
			},
		),
		http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, async ({ request }) => {
			searches.push(new URL(request.url).search);
			const body = (await request.json()) as RedriveBody;
			if (body.dryRun === true) {
				dryRuns.push(body);
				order.push('dry run');
				return respond(dryRun);
			}
			loops.push(body);
			order.push('loop');
			return respond(loop[loops.length - 1]);
		}),
	);
	return { dryRuns, loops, searches, countReads, order };
}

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

describe('RedriveButton: the dry run and the confirm', () => {
	it('WHEN Retry all is clicked THEN the counts are read first, then one dry run carries the filter with deadLetteredTo fixed at Relay\'s settledBefore, and the dialog asks "Retry 1,200 failed jobs?", described by what a retry does (FAIL-07)', async () => {
		const user = userEvent.setup();
		const { dryRuns, loops, countReads, order } = answerRedrive({
			redriven: 0,
			remaining: 1200,
		});
		renderWithProviders(<RedriveButton filter={TAB} />);

		const dialog = await openConfirm(user);

		expect(order).toStrictEqual(['counts', 'dry run']);
		expect(countReads.map((params) => params.toString())).toStrictEqual(['']);

		expect(dialog).toHaveAccessibleName('Retry 1,200 failed jobs?');
		expect(dialog).toHaveAccessibleDescription(
			"Each job resumes where it stopped. Jobs that fail from now on aren't included, and retried pipeline batches count against your limits, so some may have to wait for running jobs to finish.",
		);
		expect(dryRuns).toStrictEqual([
			{
				errorCode: 'ATTEMPTS_EXHAUSTED',
				deadLetteredTo: SETTLED_BEFORE,
				dryRun: true,
			},
		]);
		expect(loops).toHaveLength(0);
	});

	it('WHEN exactly one job matches THEN the dialog asks "Retry 1 failed job?"', async () => {
		const user = userEvent.setup();
		answerRedrive({ redriven: 0, remaining: 1 });
		renderWithProviders(<RedriveButton filter={TAB} />);

		expect(await openConfirm(user)).toHaveAccessibleName('Retry 1 failed job?');
	});

	it('WHEN the dry run finds nothing THEN no dialog opens, nothing more is sent, and it says so', async () => {
		const user = userEvent.setup();
		const { dryRuns, loops } = answerRedrive({ redriven: 0, remaining: 0 });
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'No failed jobs match these filters.',
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(dryRuns).toHaveLength(1);
		expect(loops).toHaveLength(0);
	});

	it.each([
		['in the future', '2026-12-07T11:00:00.000Z'],
		["after Relay's settledBefore", '2026-12-07T09:59:55.000Z'],
		["at Relay's settledBefore", SETTLED_BEFORE],
	])(
		'WHEN the filter starts %s THEN no dry run is sent and it says nothing matches',
		async (_case, deadLetteredFrom) => {
			const user = userEvent.setup();
			const { dryRuns, countReads } = answerRedrive({
				redriven: 0,
				remaining: 5,
			});
			renderWithProviders(
				<RedriveButton filter={{ ...TAB, deadLetteredFrom }} />,
			);

			await user.click(screen.getByRole('button', { name: 'Retry all' }));

			expect(await screen.findByRole('status')).toHaveTextContent(
				'No failed jobs match these filters.',
			);
			expect(countReads).toHaveLength(1);
			expect(dryRuns).toHaveLength(0);
		},
	);

	it("WHEN the counts say the tab's reason has no failed jobs THEN no dry run is sent and it says nothing matches", async () => {
		const user = userEvent.setup();
		const { dryRuns, countReads } = answerRedrive(
			{ redriven: 0, remaining: 5 },
			[],
			deadLetterCounts({ TERMINAL_FAILURE: 4 }, SETTLED_BEFORE),
		);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.click(screen.getByRole('button', { name: 'Retry all' }));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'No failed jobs match these filters.',
		);
		expect(countReads).toHaveLength(1);
		expect(dryRuns).toHaveLength(0);
	});

	it('WHEN the counts are already cached THEN Retry all still reads them afresh and fixes the end at the fresh settledBefore', async () => {
		const user = userEvent.setup();
		const fresh = '2026-12-07T09:59:58.000Z';
		let reads = 0;
		const { dryRuns } = answerRedrive({ redriven: 0, remaining: 3 }, [], () => {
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
		expect(dryRuns.map((body) => body.deadLetteredTo)).toStrictEqual([fresh]);
	});

	it("WHEN the browser's clock is an hour ahead of Relay's THEN the dry run and the loop still end at Relay's settledBefore", async () => {
		vi.setSystemTime(new Date('2026-12-07T11:00:00.000Z'));
		const user = userEvent.setup();
		const { dryRuns, loops } = answerRedrive({ redriven: 0, remaining: 2 }, [
			{ redriven: 2, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);
		await screen.findByText('Retried 2 failed jobs.');

		expect(
			[...dryRuns, ...loops].map((body) => body.deadLetteredTo),
		).toStrictEqual([SETTLED_BEFORE, SETTLED_BEFORE]);
	});

	it('WHEN the filter has a type and a window THEN the counts read carries the three, never the errorCode', async () => {
		const user = userEvent.setup();
		const { countReads } = answerRedrive({ redriven: 0, remaining: 3 });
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

	it('WHEN the counts read fails on the server THEN it is toasted with its reference, no dry run is sent, and Retry all is offered again', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { dryRuns } = answerRedrive({ redriven: 0, remaining: 3 }, [], () =>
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
		expect(dryRuns).toHaveLength(0);
	});

	it('WHEN Back is clicked in the dialog THEN nothing is retried and Retry all is offered again', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive({ redriven: 0, remaining: 3 });
		renderWithProviders(<RedriveButton filter={TAB} />);

		await openConfirm(user);
		await user.click(screen.getByRole('button', { name: 'Back' }));
		await settle();

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Retry all' })).toBeEnabled();
		expect(loops).toHaveLength(0);
	});

	it('WHEN Retry all is double-clicked THEN one dry run is sent, and the button reads Checking… while it runs', async () => {
		const user = userEvent.setup();
		const held = deferred();
		const { dryRuns } = answerRedrive(async () => {
			await held.promise;
			return ok({ redriven: 0, remaining: 3 }, { status: 202 });
		});
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.dblClick(screen.getByRole('button', { name: 'Retry all' }));

		const checking = screen.getByRole('button', { name: 'Checking…' });
		expect(checking).toHaveAttribute('aria-disabled', 'true');
		expect(checking).toHaveAttribute('aria-busy', 'true');
		held.resolve();
		await screen.findByRole('dialog');
		expect(dryRuns).toHaveLength(1);
	});

	it('WHEN Retry all is double-clicked and the dry run answers at once THEN one dry run is sent and one dialog stays open', async () => {
		const user = userEvent.setup();
		const { dryRuns } = answerRedrive({ redriven: 0, remaining: 3 });
		renderWithProviders(<RedriveButton filter={TAB} />);

		await user.dblClick(screen.getByRole('button', { name: 'Retry all' }));
		await settle();

		expect(screen.getAllByRole('dialog')).toHaveLength(1);
		expect(screen.getByRole('dialog')).toHaveAccessibleName(
			'Retry 3 failed jobs?',
		);
		expect(dryRuns).toHaveLength(1);
	});

	it('WHEN the page passes disabled THEN Retry all is aria-disabled and a press sends nothing', async () => {
		const user = userEvent.setup();
		const { dryRuns } = answerRedrive({ redriven: 0, remaining: 3 });
		renderWithProviders(<RedriveButton filter={TAB} disabled />);
		const retryAll = screen.getByRole('button', { name: 'Retry all' });

		await user.click(retryAll);
		await settle();

		expect(retryAll).toHaveAttribute('aria-disabled', 'true');
		expect(retryAll).toHaveFocus();
		expect(dryRuns).toHaveLength(0);
	});

	it('WHEN the page disables Retry all while it holds focus, as when a run empties the list THEN it keeps focus', async () => {
		const user = userEvent.setup();
		answerRedrive({ redriven: 0, remaining: 1 }, [
			{ redriven: 1, remaining: 0 },
		]);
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
			answerRedrive({ redriven: 0, remaining: 3 });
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
		const { loops } = answerRedrive({ redriven: 0, remaining: 3 });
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
	it('WHEN confirmed THEN it loops to remaining 0 in three calls of limit 500 and dryRun false, each with the dry run filter, and says how many were retried (FAIL-07, FAIL-10, FAIL-15, FAIL-17)', async () => {
		const user = userEvent.setup();
		const onFinished = vi.fn();
		const { dryRuns, loops, searches } = answerRedrive(
			{ redriven: 0, remaining: 1200 },
			[
				{ redriven: 500, remaining: 700 },
				{ redriven: 500, remaining: 200 },
				{ redriven: 200, remaining: 0 },
			],
		);
		renderWithProviders(<RedriveButton filter={TAB} onFinished={onFinished} />);

		await confirmAll(user);

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Retried 1,200 failed jobs.',
		);
		expect(loops).toStrictEqual(
			Array.from({ length: 3 }, () => ({
				errorCode: 'ATTEMPTS_EXHAUSTED',
				deadLetteredTo: dryRuns[0].deadLetteredTo,
				limit: 500,
				dryRun: false,
			})),
		);
		expect(searches).toStrictEqual(['', '', '', '']);
		expect(onFinished).toHaveBeenCalledExactlyOnceWith({
			errorCode: 'ATTEMPTS_EXHAUSTED',
			redriven: 1200,
			remaining: 0,
		});
		expect(screen.getByRole('button', { name: 'Retry all' })).toBeEnabled();
	});

	it('WHEN a call re-drives nothing while jobs remain THEN the loop stops there with the caps-full copy (FAIL-08)', async () => {
		const user = userEvent.setup();
		const onFinished = vi.fn();
		const { loops } = answerRedrive({ redriven: 0, remaining: 800 }, [
			{ redriven: 500, remaining: 300 },
			{ redriven: 0, remaining: 300 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} onFinished={onFinished} />);

		await confirmAll(user);

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Retried 500 failed jobs. 300 more can be retried once running jobs finish.',
		);
		await settle();
		expect(loops).toHaveLength(2);
		expect(onFinished).toHaveBeenCalledExactlyOnceWith({
			errorCode: 'ATTEMPTS_EXHAUSTED',
			redriven: 500,
			remaining: 300,
		});
	});

	it('WHEN the first call re-drives nothing THEN only the caps-full copy shows (FAIL-08)', async () => {
		const user = userEvent.setup();
		const { loops } = answerRedrive({ redriven: 0, remaining: 40 }, [
			{ redriven: 0, remaining: 40 },
		]);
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
		answerRedrive({ redriven: 0, remaining: 600 }, [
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
		answerRedrive(async () => {
			await counted.promise;
			return ok({ redriven: 0, remaining: 600 }, { status: 202 });
		}, [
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
		const { loops } = answerRedrive({ redriven: 0, remaining: 2 }, [
			{ redriven: 2, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await openConfirm(user);
		await user.dblClick(screen.getByRole('button', { name: 'Start retrying' }));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Retried 2 failed jobs.',
		);
		await settle();
		expect(loops).toHaveLength(1);
	});

	it("WHEN the filter has type 'image.process' and a deadLetteredFrom THEN the dry-run body and every loop body carry both (FAIL-07, DC14)", async () => {
		const user = userEvent.setup();
		const filter: RedriveFilter = {
			type: 'image.process',
			errorCode: 'DELIVERY_ABANDONED',
			deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
		};
		const { dryRuns, loops } = answerRedrive({ redriven: 0, remaining: 700 }, [
			{ redriven: 500, remaining: 200 },
			{ redriven: 200, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={filter} />);

		await confirmAll(user);
		await screen.findByText('Retried 700 failed jobs.');

		const fixed = { ...filter, deadLetteredTo: SETTLED_BEFORE };
		expect(dryRuns).toStrictEqual([{ ...fixed, dryRun: true }]);
		expect(loops).toStrictEqual([
			{ ...fixed, limit: 500, dryRun: false },
			{ ...fixed, limit: 500, dryRun: false },
		]);
	});

	it("WHEN the user's end is later than Relay's settledBefore THEN every body carries settledBefore instead (FAIL-16)", async () => {
		const user = userEvent.setup();
		const { dryRuns, loops } = answerRedrive({ redriven: 0, remaining: 3 }, [
			{ redriven: 3, remaining: 0 },
		]);
		renderWithProviders(
			<RedriveButton
				filter={{ ...TAB, deadLetteredTo: '2026-12-08T00:00:00.000+02:00' }}
			/>,
		);

		await confirmAll(user);
		await screen.findByText('Retried 3 failed jobs.');

		expect(
			[...dryRuns, ...loops].map((body) => body.deadLetteredTo),
		).toStrictEqual([SETTLED_BEFORE, SETTLED_BEFORE]);
	});

	it("WHEN the user's end is earlier than Relay's settledBefore THEN every body carries the user's end unchanged (FAIL-16)", async () => {
		const user = userEvent.setup();
		const deadLetteredTo = '2026-12-06T18:30:00.000+02:00';
		const { dryRuns, loops } = answerRedrive({ redriven: 0, remaining: 3 }, [
			{ redriven: 3, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={{ ...TAB, deadLetteredTo }} />);

		await confirmAll(user);
		await screen.findByText('Retried 3 failed jobs.');

		expect(
			[...dryRuns, ...loops].map((body) => body.deadLetteredTo),
		).toStrictEqual([deadLetteredTo, deadLetteredTo]);
	});

	it('WHEN any request is sent THEN its body carries the errorCode and a deadLetteredTo, so it always has a filter (FAIL-09)', async () => {
		const user = userEvent.setup();
		const { dryRuns, loops } = answerRedrive({ redriven: 0, remaining: 1000 }, [
			{ redriven: 500, remaining: 500 },
			{ redriven: 500, remaining: 0 },
		]);
		renderWithProviders(<RedriveButton filter={TAB} />);

		await confirmAll(user);
		await screen.findByText('Retried 1,000 failed jobs.');

		for (const body of [...dryRuns, ...loops]) {
			expect(body).toMatchObject({
				errorCode: 'ATTEMPTS_EXHAUSTED',
				deadLetteredTo: expect.any(String),
			});
		}
		expect(dryRuns.length + loops.length).toBe(3);
	});

	it('WHEN a call gets no answer THEN the loop stops with the count, sends nothing more, and Resume carries on', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { loops } = answerRedrive({ redriven: 0, remaining: 900 }, [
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
		const { loops } = answerRedrive({ redriven: 0, remaining: 900 }, [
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
		const { loops } = answerRedrive({ redriven: 0, remaining: 1500 }, [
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
		const { loops } = answerRedrive({ redriven: 0, remaining: 900 }, [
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
		answerRedrive({ redriven: 0, remaining: 900 }, [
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
		const { loops } = answerRedrive({ redriven: 0, remaining: 1500 }, [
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

	it('WHEN the button is hidden during the dry run and shown again THEN Retry all is offered again', async () => {
		const user = userEvent.setup();
		const held = deferred();
		answerRedrive(async () => {
			await held.promise;
			return ok({ redriven: 0, remaining: 3 }, { status: 202 });
		});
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

	it('WHEN rendered in Strict Mode THEN one dry run and the loop still runs to the end', async () => {
		const user = userEvent.setup();
		const { dryRuns, loops } = answerRedrive({ redriven: 0, remaining: 1000 }, [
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
		expect(dryRuns).toHaveLength(1);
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
		const { dryRuns, loops } = answerRedrive({ redriven: 0, remaining: 1500 }, [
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
			dryRuns[0].deadLetteredTo,
			dryRuns[0].deadLetteredTo,
			dryRuns[0].deadLetteredTo,
			dryRuns[0].deadLetteredTo,
		]);
		expect(dryRuns).toHaveLength(1);
	});

	it('WHEN the dry run is rate limited THEN the status reads the wait once while the timer counts it down unannounced', async () => {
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

	it('WHEN the dry run is rate limited without a readable Retry-After THEN it says "try again shortly" and Retry all can be pressed again, with no toast', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { dryRuns } = answerRedrive(() =>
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
		expect(dryRuns).toHaveLength(1);
	});

	it('WHEN a loop call is rate limited without a readable Retry-After THEN it says it stopped and why, and Resume can be pressed at once', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { loops } = answerRedrive({ redriven: 0, remaining: 900 }, [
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

	it('WHEN the dry run is rate limited THEN Retry all is disabled with the wait copy until Retry-After passes, and nothing is toasted (FAIL-11)', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { dryRuns } = answerRedrive(rateLimited(20));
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
		expect(dryRuns).toHaveLength(1);
	});

	it('WHEN the counts read is rate limited THEN no dry run is sent, Retry all waits out Retry-After with the wait copy, and nothing is toasted', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const { dryRuns, countReads } = answerRedrive(
			{ redriven: 0, remaining: 3 },
			[],
			rateLimited(15),
		);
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
		expect(dryRuns).toHaveLength(0);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(15_000));

		expect(screen.getByRole('button', { name: 'Retry all' })).toHaveAttribute(
			'aria-disabled',
			'false',
		);
	});
});

describe('RedriveButton: onRunningChange', () => {
	it('WHEN the loop starts THEN onRunningChange(true), not before (the dry run and the dialog are no loop), and WHEN it ends THEN (false)', async () => {
		const user = userEvent.setup();
		const onRunningChange = vi.fn();
		const held = deferred();
		answerRedrive({ redriven: 0, remaining: 600 }, [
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
		answerRedrive({ redriven: 0, remaining: 900 }, [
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
		answerRedrive({ redriven: 0, remaining: 1500 }, [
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
		answerRedrive({ redriven: 0, remaining: 2 }, [
			{ redriven: 2, remaining: 0 },
		]);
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
