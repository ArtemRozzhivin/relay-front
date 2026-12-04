import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { isUuid } from '@/shared/lib';

import { useIdempotencyKey } from './use-idempotency-key';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('useIdempotencyKey', () => {
	it('WHEN get() is called again, across renders THEN the key stays the same until reset', () => {
		const { result, rerender } = renderHook(() => useIdempotencyKey());

		const first = result.current.get();
		rerender();

		expect(result.current.get()).toBe(first);
		expect(isUuid(first)).toBe(true);
		expect(first.startsWith('pipeline:')).toBe(false);
	});

	it('WHEN reset() is called THEN the next get() makes a new key', () => {
		const { result } = renderHook(() => useIdempotencyKey());
		const first = result.current.get();

		result.current.reset();
		const second = result.current.get();

		expect(second).not.toBe(first);
		expect(result.current.get()).toBe(second);
	});

	it('WHEN rerendered THEN get and reset are the same functions', () => {
		const { result, rerender } = renderHook(() => useIdempotencyKey());
		const before = result.current;

		rerender();

		expect(result.current).toBe(before);
	});

	it('WHEN crypto.randomUUID is missing (an insecure context) THEN a v4 UUID is still made', () => {
		vi.stubGlobal('crypto', {
			getRandomValues: crypto.getRandomValues.bind(crypto),
		});
		const { result } = renderHook(() => useIdempotencyKey());

		const key = result.current.get();

		expect(isUuid(key)).toBe(true);
		expect(key.charAt(14)).toBe('4');
	});
});
