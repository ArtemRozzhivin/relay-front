import type { MouseEvent } from 'react';

const PRIMARY_BUTTON = 0;
const MIDDLE_BUTTON = 1;

export type RowActivation = 'none' | 'here' | 'new-tab';

export function rowActivation(event: MouseEvent<Element>): RowActivation {
	if (event.button !== PRIMARY_BUTTON && event.button !== MIDDLE_BUTTON) {
		return 'none';
	}
	// A link or button in the row acts on its own, a modified click included.
	if (event.target instanceof Element && event.target.closest('a, button')) {
		return 'none';
	}
	// Dragging to select text in a row ends in a click too.
	if (window.getSelection()?.isCollapsed === false) return 'none';
	const wantsNewTab =
		event.button === MIDDLE_BUTTON ||
		event.ctrlKey ||
		event.metaKey ||
		event.shiftKey;
	return wantsNewTab ? 'new-tab' : 'here';
}
