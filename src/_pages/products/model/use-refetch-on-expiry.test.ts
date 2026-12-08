import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useRefetchOnExpiry } from './use-refetch-on-expiry';

function controlledRefetch() {
	const settles: Array<() => void> = [];
	const refetch = vi.fn(
		() =>
			new Promise<void>((resolve) => {
				settles.push(resolve);
			}),
	);
	const settleLast = () => act(async () => settles.at(-1)?.());
	return { refetch, settleLast };
}

describe('useRefetchOnExpiry', () => {
	it('WHEN it is called 20 times in a burst THEN the list is refetched once, and a call after that refetch settles refetches again (PROD-09, R17)', async () => {
		const { refetch, settleLast } = controlledRefetch();
		const { result } = renderHook(() => useRefetchOnExpiry(refetch));

		for (let call = 0; call < 20; call += 1) result.current();
		expect(refetch).toHaveBeenCalledTimes(1);

		await settleLast();
		result.current();

		expect(refetch).toHaveBeenCalledTimes(2);
	});

	it('WHEN calls keep coming while the refetch is in flight THEN they are ignored until it settles', async () => {
		const { refetch, settleLast } = controlledRefetch();
		const { result } = renderHook(() => useRefetchOnExpiry(refetch));

		result.current();
		await act(async () => {});
		result.current();
		result.current();
		expect(refetch).toHaveBeenCalledTimes(1);

		await settleLast();
		result.current();
		result.current();
		expect(refetch).toHaveBeenCalledTimes(2);
	});

	it('WHEN the refetch fails or throws THEN the next call still refetches', async () => {
		const refetch = vi
			.fn<() => Promise<unknown>>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockImplementationOnce(() => {
				throw new Error('not started');
			})
			.mockResolvedValue(undefined);
		const { result } = renderHook(() => useRefetchOnExpiry(refetch));

		result.current();
		await act(async () => {});
		result.current();
		await act(async () => {});
		result.current();

		expect(refetch).toHaveBeenCalledTimes(3);
	});
});
