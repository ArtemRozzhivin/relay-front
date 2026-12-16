'use client';

import { type RefCallback, useCallback } from 'react';

const focusFellToBody = (): boolean =>
	document.activeElement === null || document.activeElement === document.body;

function focusHeading(heading: HTMLElement): void {
	if (!heading.hasAttribute('tabindex')) {
		heading.tabIndex = -1;
		// Only for this landing: left on, a click on the heading's text would focus it.
		heading.addEventListener(
			'blur',
			() => heading.removeAttribute('tabindex'),
			{
				once: true,
			},
		);
	}
	heading.focus();
}

export function useHeadingFocusRescue<T extends HTMLElement>(
	headingId: string,
): RefCallback<T> {
	return useCallback(
		(node: T | null) => {
			if (node === null) return undefined;

			let holdsFocus = node.contains(document.activeElement);
			const onFocusIn = (): void => {
				holdsFocus = true;
			};
			const onFocusOut = (event: FocusEvent): void => {
				// Focus that fell to the body, as from a control disabled while pending, is still its own.
				if (event.relatedTarget !== null) holdsFocus = false;
			};
			node.addEventListener('focusin', onFocusIn);
			node.addEventListener('focusout', onFocusOut);

			return () => {
				node.removeEventListener('focusin', onFocusIn);
				node.removeEventListener('focusout', onFocusOut);
				if (!holdsFocus) return;
				// After React's commit: the heading of the new render is the one to land on.
				queueMicrotask(() => {
					const heading = document.getElementById(headingId);
					if (node.isConnected || !focusFellToBody() || heading === null) {
						return;
					}
					focusHeading(heading);
				});
			};
		},
		[headingId],
	);
}
