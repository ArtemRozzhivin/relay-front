import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useRetryAfterCountdown } from './use-retry-after-countdown';

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'));
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useRetryAfterCountdown', () => {
	it('WHEN nothing has started THEN not blocked', () => {
		const { result } = renderHook(() => useRetryAfterCountdown());

		expect(result.current).toMatchObject({ remaining: 0, isBlocked: false });
	});

	it('WHEN started with 3 s THEN it counts down each second and reaches 0', () => {
		const { result } = renderHook(() => useRetryAfterCountdown());

		act(() => result.current.start(3));
		expect(result.current).toMatchObject({ remaining: 3, isBlocked: true });

		act(() => vi.advanceTimersByTime(1000));
		expect(result.current.remaining).toBe(2);

		act(() => vi.advanceTimersByTime(1000));
		expect(result.current.remaining).toBe(1);

		act(() => vi.advanceTimersByTime(1000));
		expect(result.current).toMatchObject({ remaining: 0, isBlocked: false });
		expect(vi.getTimerCount()).toBe(0);
	});

	it('WHEN the tab slept past the deadline THEN the next tick frees it at once', () => {
		const { result } = renderHook(() => useRetryAfterCountdown());
		act(() => result.current.start(60));

		vi.setSystemTime(Date.now() + 61_000);
		act(() => vi.advanceTimersByTime(250));

		expect(result.current).toMatchObject({ remaining: 0, isBlocked: false });
	});

	it('WHEN started with a fraction THEN it rounds up, so the wait is never shorter', () => {
		const { result } = renderHook(() => useRetryAfterCountdown());

		act(() => result.current.start(1.2));

		expect(result.current.remaining).toBe(2);
	});

	it('WHEN started again THEN the new wait replaces the old one', () => {
		const { result } = renderHook(() => useRetryAfterCountdown());
		act(() => result.current.start(10));

		act(() => result.current.start(2));
		act(() => vi.advanceTimersByTime(2000));

		expect(result.current.isBlocked).toBe(false);
	});

	it.each([[null], [undefined], [0], [-5], [Number.NaN]])(
		'WHEN started with %s THEN nothing is blocked',
		(seconds) => {
			const { result } = renderHook(() => useRetryAfterCountdown());

			act(() => result.current.start(seconds));

			expect(result.current.isBlocked).toBe(false);
			expect(vi.getTimerCount()).toBe(0);
		},
	);

	it('WHEN reset mid-countdown THEN it is no longer blocked and its timer is cleared', () => {
		const { result } = renderHook(() => useRetryAfterCountdown());
		act(() => result.current.start(30));

		act(() => result.current.reset());

		expect(result.current).toMatchObject({ remaining: 0, isBlocked: false });
		expect(vi.getTimerCount()).toBe(0);
		act(() => vi.advanceTimersByTime(1000));
		expect(result.current.remaining).toBe(0);
	});

	it('WHEN reset and started again THEN the new wait counts down', () => {
		const { result } = renderHook(() => useRetryAfterCountdown());
		act(() => result.current.start(30));
		act(() => result.current.reset());

		act(() => result.current.start(2));
		expect(result.current.remaining).toBe(2);
		act(() => vi.advanceTimersByTime(2000));

		expect(result.current.isBlocked).toBe(false);
	});

	it('WHEN unmounted mid-countdown THEN its timer is cleared', () => {
		const { result, unmount } = renderHook(() => useRetryAfterCountdown());
		act(() => result.current.start(30));

		unmount();

		expect(vi.getTimerCount()).toBe(0);
	});
});
