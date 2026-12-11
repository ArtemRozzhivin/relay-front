import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
	socketConnected,
	socketCreated,
	socketDisconnected,
	type SocketStatus,
} from '@/shared/api';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { ConnectionBadge } from './connection-badge';

function renderBadge(status: SocketStatus) {
	return renderWithProviders(<ConnectionBadge />, {
		preloadedState: {
			...signedInState(),
			socketStatus: { status, since: status === 'idle' ? null : 1_000 },
		},
	});
}

describe('ConnectionBadge', () => {
	it('WHEN a menu or dialog aria-hides the page THEN the badge region stays exposed as aria-live', () => {
		renderBadge('live');

		expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
	});

	it.each<[SocketStatus, string]>([
		['live', 'Live'],
		['reconnecting', 'Reconnecting…'],
		['offline', 'Offline'],
	])('WHEN the socket is %s THEN the badge reads "%s"', (status, label) => {
		renderBadge(status);

		expect(screen.getByRole('status')).toHaveTextContent(
			`Connection: ${label}`,
		);
		expect(screen.getByText(label)).toBeVisible();
	});

	it.each<SocketStatus>(['idle', 'connecting'])(
		'WHEN the socket is %s THEN the status region is empty',
		(status) => {
			renderBadge(status);

			expect(screen.getByRole('status')).toBeEmptyDOMElement();
		},
	);

	it('WHEN the first connect succeeds and later drops THEN nothing, then Live, then Reconnecting…', () => {
		const { store } = renderBadge('idle');
		const region = screen.getByRole('status');

		act(() => {
			store.dispatch(socketCreated());
		});
		expect(region).toBeEmptyDOMElement();

		act(() => {
			store.dispatch(socketConnected());
		});
		expect(region).toHaveTextContent('Live');

		act(() => {
			store.dispatch(
				socketDisconnected({
					online: true,
					wasLive: true,
					offlineMarkPassed: false,
				}),
			);
		});
		expect(region).toHaveTextContent('Reconnecting…');
		expect(screen.getByRole('status')).toBe(region);
	});
});
