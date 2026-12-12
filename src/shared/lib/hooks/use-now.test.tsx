import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNow } from './use-now';

const MINUTE = 60_000;

const START = new Date('2026-12-04T10:00:00.000Z').getTime();

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(START);
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useNow', () => {
	it('WHEN it is read THEN it gives the time now, and moves on each interval', () => {
		const { result } = renderHook(() => useNow(MINUTE));
		expect(result.current).toBe(START);

		act(() => vi.advanceTimersByTime(MINUTE - 1));
		expect(result.current).toBe(START);

		act(() => vi.advanceTimersByTime(1));
		expect(result.current).toBe(START + MINUTE);
	});

	it('WHEN many components read the same interval THEN one timer serves them all, and it stops with the last of them', () => {
		const readers = Array.from({ length: 3 }, () =>
			renderHook(() => useNow(MINUTE)),
		);
		expect(vi.getTimerCount()).toBe(1);

		act(() => vi.advanceTimersByTime(MINUTE));
		expect(readers.map(({ result }) => result.current)).toStrictEqual([
			START + MINUTE,
			START + MINUTE,
			START + MINUTE,
		]);

		readers[0].unmount();
		readers[1].unmount();
		expect(vi.getTimerCount()).toBe(1);

		readers[2].unmount();
		expect(vi.getTimerCount()).toBe(0);
	});

	it('WHEN a component reads it after no one has for a while THEN it gets the time now, not when the last reader left', () => {
		renderHook(() => useNow(MINUTE)).unmount();
		vi.setSystemTime(START + 10 * MINUTE);

		const { result } = renderHook(() => useNow(MINUTE));

		expect(result.current).toBe(START + 10 * MINUTE);
	});
});
