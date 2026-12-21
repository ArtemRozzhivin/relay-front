'use client';

import { type RefCallback, useCallback } from 'react';

// Read by the page's scroll padding, so the bar never hides what focus moves to.
const HEIGHT = '--selection-bar-height';

export function useSelectionBarHeight(): RefCallback<HTMLElement> {
	return useCallback((bar: HTMLElement | null) => {
		if (bar === null) return undefined;
		const root = document.documentElement;
		const observer = new ResizeObserver(() => {
			root.style.setProperty(HEIGHT, `${bar.offsetHeight}px`);
		});
		observer.observe(bar, { box: 'border-box' });
		return () => {
			observer.disconnect();
			root.style.removeProperty(HEIGHT);
		};
	}, []);
}
