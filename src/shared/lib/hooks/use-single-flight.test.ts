import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '@/__tests__/async';

import { useSingleFlight } from './use-single-flight';

describe('useSingleFlight', () => {
	it('WHEN run is called twice in the same tick THEN the task runs once and the second call resolves undefined', async () => {
		const { result } = renderHook(() => useSingleFlight<'save'>());
		const held = deferred<string>();
		const task = vi.fn(() => held.promise);

		let first!: Promise<string | undefined>;
		let second!: Promise<string | undefined>;
		act(() => {
			first = result.current.run('save', task);
			second = result.current.run('save', task);
		});
		expect(result.current.pending).toBe('save');
		await act(async () => {
			held.resolve('done');
			await first;
		});

		expect(task).toHaveBeenCalledOnce();
		await expect(first).resolves.toBe('done');
		await expect(second).resolves.toBeUndefined();
		expect(result.current.pending).toBeNull();
	});

	it('WHEN the task throws THEN pending clears and the next run goes ahead', async () => {
		const { result } = renderHook(() => useSingleFlight<'save'>());

		await act(async () => {
			await expect(
				result.current.run('save', () => Promise.reject(new Error('boom'))),
			).rejects.toThrow('boom');
		});
		let next: string | undefined;
		await act(async () => {
			next = await result.current.run('save', () => Promise.resolve('again'));
		});

		expect(next).toBe('again');
		expect(result.current.pending).toBeNull();
	});

	it('WHEN run starts a task THEN isInFlight says so at once, before pending renders, and stops when it ends', async () => {
		const { result } = renderHook(() => useSingleFlight<'save'>());
		const held = deferred<string>();
		let seenAtStart: boolean | undefined;

		let running!: Promise<string | undefined>;
		act(() => {
			running = result.current.run('save', () => {
				seenAtStart = result.current.isInFlight();
				return held.promise;
			});
		});
		expect(seenAtStart).toBe(true);
		await act(async () => {
			held.resolve('done');
			await running;
		});

		expect(result.current.isInFlight()).toBe(false);
	});

	it('WHEN the component unmounts while a task awaits THEN isMounted turns false for it', async () => {
		const { result, unmount } = renderHook(() => useSingleFlight<'save'>());
		const held = deferred<string>();
		const { isMounted } = result.current;
		expect(isMounted()).toBe(true);

		let running!: Promise<boolean | undefined>;
		act(() => {
			running = result.current.run('save', async () => {
				await held.promise;
				return isMounted();
			});
		});
		unmount();
		held.resolve('done');

		await expect(running).resolves.toBe(false);
	});

	it('WHEN blocked THEN run ignores the call until the block lifts', async () => {
		const task = vi.fn(() => Promise.resolve('done'));
		const { result, rerender } = renderHook(
			({ blocked }) => useSingleFlight<'save'>(blocked),
			{ initialProps: { blocked: true } },
		);

		await act(async () => {
			await expect(result.current.run('save', task)).resolves.toBeUndefined();
		});
		expect(task).not.toHaveBeenCalled();

		rerender({ blocked: false });
		await act(async () => {
			await expect(result.current.run('save', task)).resolves.toBe('done');
		});
		expect(task).toHaveBeenCalledOnce();
	});
});
