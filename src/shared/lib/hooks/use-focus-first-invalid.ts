'use client';

import { type RefObject, useEffect, useRef } from 'react';

/**
 * Pair with `useForm({ shouldFocusError: false })`: react-hook-form focuses an invalid field before
 * React renders its `aria-invalid` and message, so a screen reader reads it as valid. This moves
 * focus to the first `aria-invalid` control in the ref'd element after the render that follows
 * each submit, client-side and server errors alike.
 */
export function useFocusFirstInvalid<T extends HTMLElement>(
	submitCount: number,
): RefObject<T | null> {
	const ref = useRef<T>(null);

	useEffect(() => {
		if (submitCount === 0) return;
		ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
	}, [submitCount]);

	return ref;
}
