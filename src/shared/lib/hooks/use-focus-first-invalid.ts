'use client';

import { type RefObject, useEffect, useRef } from 'react';

/**
 * Pair with `useForm({ shouldFocusError: false })`: react-hook-form focuses an invalid field before
 * React renders its `aria-invalid` and message, so a screen reader reads it as valid. This moves
 * focus to the first `aria-invalid` control in the ref'd element after the render that follows
 * each submit, client-side and server errors alike. A control that already holds focus (Enter
 * pressed in an empty field) is left and focused again, so its new message is read too.
 */
export function useFocusFirstInvalid<T extends HTMLElement>(
	submitCount: number,
): RefObject<T | null> {
	const ref = useRef<T>(null);

	useEffect(() => {
		if (submitCount === 0) return;
		const invalid = ref.current?.querySelector<HTMLElement>(
			'[aria-invalid="true"]',
		);
		if (!invalid) return;
		// Focusing the control that already has focus fires no event, so nothing would be read.
		if (invalid === document.activeElement) invalid.blur();
		invalid.focus();
	}, [submitCount]);

	return ref;
}
