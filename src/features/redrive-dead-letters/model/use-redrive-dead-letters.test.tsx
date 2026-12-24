import { act } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deferred, settle } from '@/__tests__/async';
import { deadLetterCounts } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { RedriveFilter } from './redrive-filter';
import { useRedriveDeadLetters } from './use-redrive-dead-letters';

const NOW = '2026-12-07T10:00:00.000Z';

const TAB: RedriveFilter = { errorCode: 'TERMINAL_FAILURE' };

const SETTLED_BEFORE = '2026-12-07T09:59:52.000Z';

type Answer = () => Response | Promise<Response>;

const counted =
	(count: number): Answer =>
	() =>
		ok(deadLetterCounts({ TERMINAL_FAILURE: count }, SETTLED_BEFORE));

function answerRedrive(
	remaining: number,
	loop: Answer[],
	countsAnswers: Answer[] = [counted(remaining)],
) {
	const countReads: URLSearchParams[] = [];
	const loops: Record<string, unknown>[] = [];
	server.use(
		http.get(
			`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`,
			({ request }) => {
				countReads.push(new URL(request.url).searchParams);
				return countsAnswers[
					Math.min(countReads.length, countsAnswers.length) - 1
				]();
			},
		),
		http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, async ({ request }) => {
			loops.push((await request.json()) as Record<string, unknown>);
			const answer = loop[loops.length - 1];
			return answer
				? answer()
				: fail(500, 'INTERNAL_ERROR', 'No answer scripted for this call');
		}),
	);
	return { countReads, loops };
}

const answered = (redriven: number, remaining: number) => () =>
	ok({ redriven, remaining }, { status: 202 });

function renderRedrive(filter: RedriveFilter = TAB) {
	return renderHookWithProviders(() => useRedriveDeadLetters({ filter }));
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
	vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useRedriveDeadLetters', () => {
	it("WHEN start is called THEN the filter is counted, then the window ending at settledBefore, whose count of the tab's reason the dialog holds, and nothing is POSTed until confirm", async () => {
		const { countReads, loops } = answerRedrive(
			3,
			[answered(3, 0)],
			[counted(5), counted(3)],
		);
		const { result } = renderRedrive({
			...TAB,
			type: 'ai.enrich',
			deadLetteredFrom: '2026-12-01T00:00:00.000Z',
		});

		await act(() => result.current.start());

		expect(result.current.view).toMatchObject({
			phase: 'confirming',
			remaining: 3,
		});
		expect(
			countReads.map((params) => Object.fromEntries(params)),
		).toStrictEqual([
			{ type: 'ai.enrich', deadLetteredFrom: '2026-12-01T00:00:00.000Z' },
			{
				type: 'ai.enrich',
				deadLetteredFrom: '2026-12-01T00:00:00.000Z',
				deadLetteredTo: SETTLED_BEFORE,
			},
		]);
		expect(loops).toHaveLength(0);

		await act(() => result.current.confirm());

		expect(loops).toStrictEqual([
			{
				type: 'ai.enrich',
				errorCode: 'TERMINAL_FAILURE',
				deadLetteredFrom: '2026-12-01T00:00:00.000Z',
				deadLetteredTo: SETTLED_BEFORE,
				limit: 500,
			},
		]);
	});

	it('WHEN the filter ends before settledBefore THEN its one counts read is the count, and the loop keeps that end', async () => {
		const end = '2026-12-06T00:00:00.000Z';
		const { countReads, loops } = answerRedrive(4, [answered(4, 0)]);
		const { result } = renderRedrive({ ...TAB, deadLetteredTo: end });

		await act(() => result.current.start());

		expect(result.current.view).toMatchObject({
			phase: 'confirming',
			remaining: 4,
		});
		expect(countReads).toHaveLength(1);
		await act(() => result.current.confirm());
		expect(loops[0]).toMatchObject({ deadLetteredTo: end });
	});

	it("WHEN the fixed window counts none of the tab's reason THEN nothing is retried, and nothing is POSTed", async () => {
		const { countReads, loops } = answerRedrive(
			0,
			[],
			[counted(2), counted(0)],
		);
		const { result } = renderRedrive();

		await act(() => result.current.start());

		expect(result.current.view).toMatchObject({ phase: 'nothing' });
		expect(countReads).toHaveLength(2);
		expect(loops).toHaveLength(0);
	});

	it("WHEN the fixed window's count is rate limited THEN Retry all waits for Retry-After, and nothing is POSTed", async () => {
		const { loops } = answerRedrive(
			2,
			[],
			[
				counted(2),
				() =>
					fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
						headers: { 'Retry-After': '20' },
					}),
			],
		);
		const { result } = renderRedrive();

		await act(() => result.current.start());

		expect(result.current.view).toMatchObject({
			phase: 'limited',
			rateLimit: { retryAfterSeconds: 20 },
		});
		expect(result.current.waitSeconds).toBe(20);
		expect(loops).toHaveLength(0);
	});

	it('WHEN confirm is called twice at once THEN one loop runs', async () => {
		const { loops } = answerRedrive(2, [answered(2, 0)]);
		const { result } = renderRedrive();
		await act(() => result.current.start());
		expect(result.current.view).toMatchObject({
			phase: 'confirming',
			remaining: 2,
		});

		const { confirm } = result.current;
		await act(() => Promise.all([confirm(), confirm()]));

		expect(loops).toHaveLength(1);
		expect(result.current.view).toMatchObject({ phase: 'done', redriven: 2 });
	});

	it('WHEN start is called while the loop runs THEN nothing more is sent', async () => {
		const held = deferred();
		const { countReads, loops } = answerRedrive(4, [
			async () => {
				await held.promise;
				return ok({ redriven: 4, remaining: 0 }, { status: 202 });
			},
		]);
		const { result } = renderRedrive();
		await act(() => result.current.start());

		let running!: Promise<void>;
		act(() => {
			running = result.current.confirm();
		});
		expect(result.current.view).toMatchObject({ phase: 'running' });
		await act(() => result.current.start());
		held.resolve();
		await act(() => running);

		expect(countReads).toHaveLength(2);
		expect(loops).toHaveLength(1);
		expect(result.current.view).toMatchObject({ phase: 'done', redriven: 4 });
	});

	it('WHEN a loop call is rate limited THEN resume sends nothing during the wait, nothing is sent once it ends, and only resume continues (U12)', async () => {
		const { loops } = answerRedrive(1000, [
			answered(500, 500),
			() =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '10' },
				}),
			answered(500, 0),
		]);
		const { result } = renderRedrive();
		await act(() => result.current.start());
		await act(() => result.current.confirm());

		expect(result.current.view).toMatchObject({
			phase: 'stopped',
			redriven: 500,
			rateLimit: { retryAfterSeconds: 10 },
		});
		expect(result.current.waitSeconds).toBe(10);

		await act(() => result.current.resume());
		expect(loops).toHaveLength(2);

		act(() => vi.advanceTimersByTime(10_000));
		expect(result.current.waitSeconds).toBe(0);
		await act(settle);
		expect(loops).toHaveLength(2);
		expect(result.current.view).toMatchObject({ phase: 'stopped' });

		await act(() => result.current.resume());

		expect(loops).toHaveLength(3);
		expect(loops[2]).toStrictEqual(loops[0]);
		expect(result.current.view).toMatchObject({
			phase: 'done',
			redriven: 1000,
		});
	});

	it('WHEN the caps fill THEN the run ends with the total and what is left', async () => {
		answerRedrive(700, [answered(500, 200), answered(0, 200)]);
		const { result } = renderRedrive();

		await act(() => result.current.start());
		await act(() => result.current.confirm());

		expect(result.current.view).toMatchObject({
			phase: 'caps-full',
			redriven: 500,
			remaining: 200,
		});
	});

	it.each([1, 2])(
		'WHEN unmounted while counts read %i is on its way THEN nothing more is sent',
		async (heldRead) => {
			const held = deferred();
			const holding: Answer = async () => {
				await held.promise;
				return counted(3)();
			};
			const { countReads, loops } = answerRedrive(
				3,
				[],
				heldRead === 1 ? [holding] : [counted(3), holding],
			);
			const { result, unmount } = renderRedrive();

			let counting!: Promise<void>;
			act(() => {
				counting = result.current.start();
			});
			await vi.waitFor(() => expect(countReads).toHaveLength(heldRead));
			unmount();
			held.resolve();
			await counting;
			await settle();

			expect(countReads).toHaveLength(heldRead);
			expect(loops).toHaveLength(0);
		},
	);
});
