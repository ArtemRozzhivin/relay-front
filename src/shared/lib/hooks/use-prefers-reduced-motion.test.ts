import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { usePrefersReducedMotion } from './use-prefers-reduced-motion';

const QUERY = '(prefers-reduced-motion: reduce)';

function stubMotionPreference(reduced: boolean) {
	const listeners = new Set<() => void>();
	const preference = { reduced };
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: query === QUERY && preference.reduced,
		media: query,
		addEventListener: (_type: string, listener: () => void) => {
			listeners.add(listener);
		},
		removeEventListener: (_type: string, listener: () => void) => {
			listeners.delete(listener);
		},
	}));
	return {
		listeners,
		change(next: boolean) {
			preference.reduced = next;
			listeners.forEach((notify) => notify());
		},
	};
}

describe('usePrefersReducedMotion', () => {
	it('WHEN the system allows motion THEN it reads false', () => {
		stubMotionPreference(false);

		const { result } = renderHook(() => usePrefersReducedMotion());

		expect(result.current).toBe(false);
	});

	it('WHEN the system asks for reduced motion THEN it reads true', () => {
		stubMotionPreference(true);

		const { result } = renderHook(() => usePrefersReducedMotion());

		expect(result.current).toBe(true);
	});

	it('WHEN the preference changes while mounted THEN it follows, and it stops listening on unmount', () => {
		const preference = stubMotionPreference(false);
		const { result, unmount } = renderHook(() => usePrefersReducedMotion());

		act(() => preference.change(true));
		expect(result.current).toBe(true);

		unmount();
		expect(preference.listeners.size).toBe(0);
	});
});
