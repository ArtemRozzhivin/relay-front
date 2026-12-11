import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import { selectSocketStatus, sessionEnded } from '@/shared/api';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { RealtimeProvider } from './realtime-provider';

vi.mock('./realtime/realtime-runtime', () => {
	throw new Error('Failed to load chunk');
});

describe('RealtimeProvider · the runtime chunk fails to load', () => {
	it('WHEN the runtime chunk fails to load THEN the status is offline, and a sign-out sets it back to idle', async () => {
		const store = makeStore(signedInState());
		renderWithProviders(
			<RealtimeProvider>
				<p>Jobs</p>
			</RealtimeProvider>,
			{ store },
		);

		expect(screen.getByText('Jobs')).toBeVisible();
		await waitFor(() =>
			expect(selectSocketStatus(store.getState())).toBe('offline'),
		);

		act(() => {
			store.dispatch(sessionEnded({ reason: 'expired' }));
		});

		expect(selectSocketStatus(store.getState())).toBe('idle');
	});
});
