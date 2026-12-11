import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useSingleFlight } from './use-single-flight';

function deferred(): { promise: Promise<string>; resolve: () => void } {
	let resolve!: () => void;
	const promise = new Promise<string>((done) => {
		resolve = () => done('done');
	});
	return { promise, resolve };
}

describe('useSingleFlight', () => {
	it('WHEN run is called twice in the same tick THEN the task runs once and the second call resolves undefined', async () => {
		const { result } = renderHook(() => useSingleFlight<'save'>());
		const held = deferred();
		const task = vi.fn(() => held.promise);

		let first!: Promise<string | undefined>;
		let second!: Promise<string | undefined>;
		act(() => {
			first = result.current.run('save', task);
			second = result.current.run('save', task);
		});
		expect(result.current.pending).toBe('save');
		await act(async () => {
			held.resolve();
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
