import type { JSX } from 'react';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSelectionBarHeight } from './use-selection-bar-height';

function Bar(): JSX.Element {
	return <div ref={useSelectionBarHeight()} />;
}

const height = () =>
	document.documentElement.style.getPropertyValue('--selection-bar-height');

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('useSelectionBarHeight', () => {
	it('WHEN the bar is shown and resized THEN the page knows its height, and forgets it once the bar is gone', () => {
		let resized: () => void = () => {};
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(callback: () => void) {
					resized = callback;
				}
				observe(): void {
					resized();
				}
				disconnect(): void {}
			},
		);
		let barHeight = 72;
		vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
			() => barHeight,
		);

		const { unmount } = render(<Bar />);
		expect(height()).toBe('72px');

		barHeight = 120;
		resized();
		expect(height()).toBe('120px');

		unmount();
		expect(height()).toBe('');
	});
});
