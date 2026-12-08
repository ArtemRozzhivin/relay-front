import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IMAGE_EXPIRY_REFETCH_GAP_MS as GAP } from '../config';
import { useRefetchOnExpiry } from './use-refetch-on-expiry';

const START = new Date('2026-12-08T10:00:00.000Z').getTime();

function controlledRefetch() {
	const settles: Array<() => void> = [];
	const startedAt: number[] = [];
	const refetch = vi.fn(
		() =>
			new Promise<void>((resolve) => {
				startedAt.push(Date.now() - START);
				settles.push(resolve);
			}),
	);
	const settleLast = () => act(async () => settles.at(-1)?.());
	return { refetch, startedAt, settleLast };
}

const advance = (ms: number) =>
	act(async () => {
		await vi.advanceTimersByTimeAsync(ms);
	});

function renderGuard(
	refetch: () => Promise<void>,
	{ reactStrictMode = false } = {},
) {
	return renderHook(() => useRefetchOnExpiry(refetch), { reactStrictMode });
}

describe('useRefetchOnExpiry', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
		vi.setSystemTime(START);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN it is called 20 times in a burst THEN the list is refetched once, and a call after that refetch settles refetches again once the 60 s gap ends (PROD-09, R17)', async () => {
		const { refetch, startedAt, settleLast } = controlledRefetch();
		const { result } = renderGuard(refetch);

		for (let call = 0; call < 20; call += 1) result.current();
		expect(refetch).toHaveBeenCalledTimes(1);
		await settleLast();

		await advance(1_000);
		result.current();
		await advance(GAP - 1_000 - 1);
		expect(refetch).toHaveBeenCalledTimes(1);

		await advance(1);
		expect(refetch).toHaveBeenCalledTimes(2);
		expect(startedAt).toStrictEqual([0, GAP]);
	});

	it('WHEN effects run twice under Strict Mode THEN a burst still refetches once and the gap still holds', async () => {
		const { refetch, settleLast } = controlledRefetch();
		const { result } = renderGuard(refetch, { reactStrictMode: true });

		for (let call = 0; call < 20; call += 1) result.current();
		await settleLast();
		result.current();
		await advance(GAP - 1);

		expect(refetch).toHaveBeenCalledTimes(1);
		await advance(1);
		expect(refetch).toHaveBeenCalledTimes(2);
	});

	it('WHEN calls keep coming while the refetch is in flight and inside the gap THEN they become one trailing refetch when the gap ends', async () => {
		const { refetch, startedAt, settleLast } = controlledRefetch();
		const { result } = renderGuard(refetch);

		result.current();
		await advance(5_000);
		result.current();
		result.current();
		await settleLast();
		await advance(10_000);
		result.current();
		await advance(GAP);

		expect(startedAt).toStrictEqual([0, GAP]);
	});

	it('WHEN nothing fails during the gap THEN no trailing refetch runs, and a call after the gap refetches at once', async () => {
		const { refetch, startedAt, settleLast } = controlledRefetch();
		const { result } = renderGuard(refetch);

		result.current();
		await settleLast();
		await advance(3 * GAP);
		expect(refetch).toHaveBeenCalledTimes(1);

		result.current();

		expect(startedAt).toStrictEqual([0, 3 * GAP]);
	});

	it('WHEN a READY image keeps failing after every refetch THEN the list is refetched at most once per 60 s', async () => {
		const startedAt: number[] = [];
		let onExpired = () => {};
		const brokenImage = vi.fn(async () => {
			startedAt.push(Date.now() - START);
			// The image fails again as soon as the refetched link is rendered.
			queueMicrotask(() => onExpired());
		});
		const { result } = renderGuard(brokenImage);
		onExpired = () => result.current();

		result.current();
		await advance(5 * GAP + GAP / 2);

		expect(startedAt).toStrictEqual([0, 1, 2, 3, 4, 5].map((n) => n * GAP));
	});

	it('WHEN the refetch takes longer than the gap and a call came meanwhile THEN the trailing refetch runs as soon as it settles', async () => {
		const { refetch, startedAt, settleLast } = controlledRefetch();
		const { result } = renderGuard(refetch);

		result.current();
		await advance(GAP / 2);
		result.current();
		await advance(GAP);
		await settleLast();
		await advance(0);

		expect(startedAt).toStrictEqual([0, GAP / 2 + GAP]);
	});

	it('WHEN the page unmounts with a trailing refetch pending THEN it never runs', async () => {
		const { refetch, settleLast } = controlledRefetch();
		const { result, unmount } = renderGuard(refetch);

		result.current();
		await settleLast();
		result.current();
		unmount();
		await advance(2 * GAP);

		expect(refetch).toHaveBeenCalledTimes(1);
	});

	it('WHEN the page unmounts while a refetch is in flight and a call is waiting THEN nothing runs after it settles', async () => {
		const { refetch, settleLast } = controlledRefetch();
		const { result, unmount } = renderGuard(refetch);

		result.current();
		result.current();
		unmount();
		await settleLast();
		await advance(2 * GAP);

		expect(refetch).toHaveBeenCalledTimes(1);
	});

	it('WHEN the refetch rejects THEN the guard still settles and a call after the gap refetches', async () => {
		const refetch = vi
			.fn<() => Promise<void>>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue(undefined);
		const { result } = renderGuard(refetch);

		result.current();
		await advance(GAP);
		result.current();

		expect(refetch).toHaveBeenCalledTimes(2);
	});
});
