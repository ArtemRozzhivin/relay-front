'use client';

import { type RefCallback, useCallback } from 'react';

const TABBABLE = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled]):not([type="hidden"])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])',
].join(',');

// Nearest first, those before the node ahead of those after it: whichever survives the commit wins.
function tabbableNeighbours(node: HTMLElement): HTMLElement[] {
	const before: HTMLElement[] = [];
	const after: HTMLElement[] = [];
	for (const candidate of document.querySelectorAll<HTMLElement>(TABBABLE)) {
		if (node.contains(candidate)) continue;
		if (
			node.compareDocumentPosition(candidate) & Node.DOCUMENT_POSITION_PRECEDING
		) {
			before.push(candidate);
		} else {
			after.push(candidate);
		}
	}
	return [...before.reverse(), ...after];
}

function focusFirst(candidates: HTMLElement[]): void {
	for (const candidate of candidates) {
		if (!candidate.isConnected) continue;
		candidate.focus({ preventScroll: true });
		if (document.activeElement === candidate) return;
	}
}

/**
 * A ref for a control that can remove itself once used (a Retry whose job no longer fails, a
 * Load more on the last page). If it holds focus when it goes, focus moves to the nearest control
 * before it that is still there, or else after it, instead of falling to the page's body.
 */
export function useFocusRescue<T extends HTMLElement>(): RefCallback<T> {
	return useCallback((node: T | null) => {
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
			// The node is still attached while React runs this, so its neighbours can be found now.
			const landings = tabbableNeighbours(node);
			queueMicrotask(() => {
				const active = document.activeElement;
				const focusWasLost =
					!node.isConnected && (active === null || active === document.body);
				if (focusWasLost) focusFirst(landings);
			});
		};
	}, []);
}
