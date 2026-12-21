'use client';

import { type RefCallback, type RefObject, useCallback } from 'react';

import { focusWasLost, land, landingsAround } from './focus-landing';

type FocusLanding = 'control' | 'region';

/**
 * A ref for an element that can leave the page while it holds focus: a control that removes
 * itself once used (a Retry whose job no longer fails, Load more on the last page) or a panel
 * that data replaces (an error state). Focus then moves to the nearest control left around it,
 * or with `'region'` to the nearest region still on the page, instead of falling to the body.
 * `returnFocusToRef`, when it is still on the page, is tried before either.
 */
export function useFocusRescue<T extends HTMLElement>(
	landing: FocusLanding = 'control',
	// The Ref suffix is how the React Compiler knows its .current may be read in a callback.
	returnFocusToRef?: RefObject<HTMLElement | null>,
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
				// The node is still attached while React runs this, so what surrounds it can be read now.
				const { controls, regions } = landingsAround(node);
				queueMicrotask(() => {
					if (node.isConnected || !focusWasLost()) return;
					const first = returnFocusToRef?.current;
					land({
						controls: [
							...(first ? [first] : []),
							...(landing === 'control' ? controls : []),
						],
						regions,
					});
				});
			};
		},
		[landing, returnFocusToRef],
	);
}
