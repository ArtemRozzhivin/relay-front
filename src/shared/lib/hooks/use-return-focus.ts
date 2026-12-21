'use client';

import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react';

import {
	keepFocusOnPage,
	land,
	type Landings,
	landingsAround,
	tryFocus,
} from './focus-landing';

type FocusOrigin = Landings & { opener: HTMLElement };

function captureFocusOrigin(): FocusOrigin | null {
	const opener = document.activeElement;
	if (!(opener instanceof HTMLElement) || opener === document.body) return null;
	return { opener, ...landingsAround(opener) };
}

function returnFocus(
	{ opener, ...landingsAtOpen }: FocusOrigin,
	fallback: HTMLElement | null,
): void {
	if (tryFocus(opener)) {
		keepFocusOnPage(opener);
		return;
	}
	if (!opener.isConnected && fallback !== null && tryFocus(fallback)) return;
	// A disabled opener is still in place, so what is around it now can be read.
	land(opener.isConnected ? landingsAround(opener) : landingsAtOpen);
}

/**
 * For a dialog that has no Radix trigger: remembers what held focus when `open` turned true and
 * returns a function that gives focus back to it. If that opener is disabled or gone by then,
 * focus goes to the nearest control around where it was; if it leaves the page later, as a row's
 * button a refetch removes, focus follows to its neighbour. `returnFocusToRef`, when given, is tried
 * first once the opener has left the page.
 */
export function useReturnFocus(
	open: boolean,
	// The Ref suffix is how the React Compiler knows its .current may be read in a callback.
	returnFocusToRef?: RefObject<HTMLElement | null>,
): () => void {
	const origin = useRef<FocusOrigin | null>(null);
	const wasOpen = useRef(false);

	// Runs before Radix focuses the dialog; the flag stops Strict Mode's re-run capturing the dialog.
	useLayoutEffect(() => {
		if (open && !wasOpen.current) origin.current = captureFocusOrigin();
		wasOpen.current = open;
	}, [open]);

	return useCallback(() => {
		if (origin.current !== null) {
			returnFocus(origin.current, returnFocusToRef?.current ?? null);
		}
	}, [returnFocusToRef]);
}
