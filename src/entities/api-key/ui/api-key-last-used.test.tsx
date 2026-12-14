import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { ApiKeyLastUsed } from './api-key-last-used';

const NOW = new Date('2026-12-06T12:00:00.000Z');

describe('ApiKeyLastUsed', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN the key was never used THEN it reads Never', () => {
		renderWithProviders(<ApiKeyLastUsed lastUsedAt={null} />);

		expect(screen.getByText('Never')).toBeInTheDocument();
		expect(document.querySelector('time')).toBeNull();
	});

	it('WHEN the key was used minutes ago THEN the time is relative, with the exact moment in datetime', () => {
		const lastUsedAt = '2026-12-06T11:57:00.000Z';
		renderWithProviders(<ApiKeyLastUsed lastUsedAt={lastUsedAt} />);

		const when = screen.getByText('3 minutes ago');
		expect(when.tagName).toBe('TIME');
		expect(when).toHaveAttribute('datetime', lastUsedAt);
	});

	it('WHEN the page sits idle THEN the time moves on each minute without a re-render from above', () => {
		vi.useRealTimers();
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		vi.setSystemTime(NOW);
		renderWithProviders(
			<ApiKeyLastUsed lastUsedAt="2026-12-06T11:57:00.000Z" />,
		);

		act(() => vi.advanceTimersByTime(10 * 60_000));

		expect(screen.getByText('13 minutes ago')).toBeInTheDocument();
	});

	it('WHEN the key was used days ago THEN the relative time says so', () => {
		renderWithProviders(
			<ApiKeyLastUsed lastUsedAt="2026-12-03T12:00:00.000Z" />,
		);

		expect(screen.getByText('3 days ago')).toBeInTheDocument();
	});
});
