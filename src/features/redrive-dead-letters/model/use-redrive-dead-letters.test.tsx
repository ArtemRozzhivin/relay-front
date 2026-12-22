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

type RedriveBody = Record<string, unknown>;

function answerRedrive(
	remaining: number,
	loop: Array<() => Response | Promise<Response>>,
	countsAnswer: () => Response | Promise<Response> = () =>
		ok(deadLetterCounts({ TERMINAL_FAILURE: remaining }, SETTLED_BEFORE)),
) {
	const dryRuns: RedriveBody[] = [];
	const loops: RedriveBody[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`, countsAnswer),
		http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, async ({ request }) => {
			const body = (await request.json()) as RedriveBody;
			if (body.dryRun === true) {
				dryRuns.push(body);
				return ok({ redriven: 0, remaining }, { status: 202 });
			}
			loops.push(body);
			const answer = loop[loops.length - 1];
			return answer
				? answer()
				: fail(500, 'INTERNAL_ERROR', 'No answer scripted for this call');
		}),
	);
	return { dryRuns, loops };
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
		const { dryRuns, loops } = answerRedrive(4, [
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

		expect(dryRuns).toHaveLength(1);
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

	it('WHEN the loop finishes THEN onFinished gets the tab, the total and what is left', async () => {
		answerRedrive(700, [answered(500, 200), answered(0, 200)]);
		const onFinished = vi.fn();
		const { result } = renderHookWithProviders(() =>
			useRedriveDeadLetters({ filter: TAB, onFinished }),
		);

		await act(() => result.current.start());
		await act(() => result.current.confirm());

		expect(onFinished).toHaveBeenCalledExactlyOnceWith({
			errorCode: 'TERMINAL_FAILURE',
			redriven: 500,
			remaining: 200,
		});
		expect(result.current.view).toMatchObject({
			phase: 'caps-full',
			redriven: 500,
			remaining: 200,
		});
	});

	it('WHEN unmounted while the counts read is on its way THEN no dry run is sent', async () => {
		const held = deferred();
		const { dryRuns, loops } = answerRedrive(3, [], async () => {
			await held.promise;
			return ok(deadLetterCounts({ TERMINAL_FAILURE: 3 }, SETTLED_BEFORE));
		});
		const { result, unmount } = renderRedrive();

		let counting!: Promise<void>;
		act(() => {
			counting = result.current.start();
		});
		unmount();
		held.resolve();
		await counting;
		await settle();

		expect(dryRuns).toHaveLength(0);
		expect(loops).toHaveLength(0);
	});

	it('WHEN unmounted while the dry run is on its way THEN nothing more is sent', async () => {
		const { dryRuns, loops } = answerRedrive(3, []);
		const held = deferred();
		server.use(
			http.post(
				`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`,
				async ({ request }) => {
					const body = (await request.json()) as RedriveBody;
					if (body.dryRun !== true) return undefined;
					dryRuns.push(body);
					await held.promise;
					return ok({ redriven: 0, remaining: 3 }, { status: 202 });
				},
			),
		);
		const { result, unmount } = renderRedrive();

		let counting!: Promise<void>;
		act(() => {
			counting = result.current.start();
		});
		await vi.waitFor(() => expect(dryRuns).toHaveLength(1));
		unmount();
		held.resolve();
		await counting;
		await settle();

		expect(dryRuns).toHaveLength(1);
		expect(loops).toHaveLength(0);
	});
});
