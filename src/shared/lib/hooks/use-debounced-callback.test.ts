import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDebouncedCallback } from './use-debounced-callback';

const DELAY_MS = 400;

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useDebouncedCallback', () => {
	it('WHEN it is run twice within the delay THEN the callback runs once, after the delay, with the last arguments', () => {
		const callback = vi.fn<(value: string) => void>();
		const { result } = renderHook(() =>
			useDebouncedCallback(callback, DELAY_MS),
		);

		act(() => result.current.run('4'));
		act(() => vi.advanceTimersByTime(DELAY_MS - 1));
		act(() => result.current.run('45'));
		act(() => vi.advanceTimersByTime(DELAY_MS - 1));
		expect(callback).not.toHaveBeenCalled();

		act(() => vi.advanceTimersByTime(1));
		expect(callback).toHaveBeenCalledOnce();
		expect(callback).toHaveBeenCalledWith('45');
	});

	it('WHEN a pending call is flushed THEN it runs at once and not again after the delay', () => {
		const callback = vi.fn<(value: string) => void>();
		const { result } = renderHook(() =>
			useDebouncedCallback(callback, DELAY_MS),
		);

		act(() => result.current.run('45'));
		act(() => result.current.flush());
		expect(callback).toHaveBeenCalledWith('45');

		act(() => vi.advanceTimersByTime(DELAY_MS));
		act(() => result.current.flush());
		expect(callback).toHaveBeenCalledOnce();
	});

	it('WHEN a pending call is cancelled THEN it never runs', () => {
		const callback = vi.fn<(value: string) => void>();
		const { result } = renderHook(() =>
			useDebouncedCallback(callback, DELAY_MS),
		);

		act(() => result.current.run('45'));
		act(() => result.current.cancel());
		act(() => vi.advanceTimersByTime(DELAY_MS));

		expect(callback).not.toHaveBeenCalled();
	});

	it('WHEN the component unmounts with a call pending THEN it never runs', () => {
		const callback = vi.fn<(value: string) => void>();
		const { result, unmount } = renderHook(() =>
			useDebouncedCallback(callback, DELAY_MS),
		);

		act(() => result.current.run('45'));
		unmount();
		act(() => vi.advanceTimersByTime(DELAY_MS));

		expect(callback).not.toHaveBeenCalled();
	});

	it('WHEN the callback changes before the delay ends THEN the newest one runs', () => {
		const first = vi.fn<(value: string) => void>();
		const second = vi.fn<(value: string) => void>();
		const { result, rerender } = renderHook(
			({ callback }) => useDebouncedCallback(callback, DELAY_MS),
			{ initialProps: { callback: first } },
		);

		act(() => result.current.run('45'));
		rerender({ callback: second });
		act(() => vi.advanceTimersByTime(DELAY_MS));

		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledWith('45');
	});
});
