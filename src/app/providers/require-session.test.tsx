import { useState } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initialSessionState, signedIn, signedOut } from '@/entities/session';

import { sessionEnded } from '@/shared/api';
import { fail, server, sessionUrl } from '@/shared/api/msw';
import { ROUTING_PATH, SESSION_ROUTES } from '@/shared/config';

import { viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { RequireSession } from './require-session';
import { resetStartupRefreshForTests } from './session/startup-refresh';
import { SessionGate } from './session-gate';

const router = vi.hoisted(() => ({
	replace: vi.fn<(href: string) => void>(),
	push: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

const signedOutState = {
	session: { ...initialSessionState, status: 'signed-out' as const },
};

function renderGuarded(options: Parameters<typeof renderWithProviders>[1]) {
	return renderWithProviders(
		<RequireSession>
			<p>Failed jobs</p>
		</RequireSession>,
		options,
	);
}

beforeEach(() => {
	window.history.replaceState(null, '', '/failed?type=AI_ENRICH&code=TIMEOUT');
});

afterEach(() => {
	resetStartupRefreshForTests();
	window.history.replaceState(null, '', '/');
	router.replace.mockReset();
	router.push.mockReset();
});

describe('RequireSession', () => {
	it('WHEN the visitor is signed in THEN the page renders and nobody is redirected', () => {
		renderGuarded({ preloadedState: signedInState() });

		expect(screen.getByText('Failed jobs')).toBeVisible();
		expect(router.replace).not.toHaveBeenCalled();
	});

	it('WHEN the visitor is signed out THEN they are sent to /login with the page and its query encoded in next, and the page never renders', () => {
		renderGuarded({ preloadedState: signedOutState });

		expect(router.replace).toHaveBeenCalledExactlyOnceWith(
			'/login?next=%2Ffailed%3Ftype%3DAI_ENRICH%26code%3DTIMEOUT',
		);
		expect(router.push).not.toHaveBeenCalled();
		expect(screen.queryByText('Failed jobs')).not.toBeInTheDocument();
		expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
	});

	it('WHEN the session ends while the page is open THEN the page goes away and the visitor is sent to /login with next', () => {
		const { store } = renderGuarded({ preloadedState: signedInState() });

		act(() => {
			store.dispatch(sessionEnded({ reason: 'expired' }));
		});

		expect(screen.queryByText('Failed jobs')).not.toBeInTheDocument();
		expect(router.replace).toHaveBeenCalledExactlyOnceWith(
			'/login?next=%2Ffailed%3Ftype%3DAI_ENRICH%26code%3DTIMEOUT',
		);
	});

	it('WHEN the user signs out on a page without a query THEN next holds the path alone', () => {
		window.history.replaceState(null, '', ROUTING_PATH.JOBS);
		const { store } = renderGuarded({ preloadedState: signedInState() });

		act(() => {
			store.dispatch(signedOut());
		});

		expect(router.replace).toHaveBeenCalledExactlyOnceWith(
			'/login?next=%2Fjobs',
		);
	});

	it('WHEN the start-up refresh finds no session on a dashboard page THEN the visitor is sent to /login with next, and the page never renders', async () => {
		server.use(
			http.post(`${sessionUrl}${SESSION_ROUTES.REFRESH}`, () =>
				fail(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid'),
			),
		);

		renderWithProviders(
			<SessionGate>
				<RequireSession>
					<p>Failed jobs</p>
				</RequireSession>
			</SessionGate>,
		);

		await waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(
				'/login?next=%2Ffailed%3Ftype%3DAI_ENRICH%26code%3DTIMEOUT',
			),
		);
		expect(screen.queryByText('Failed jobs')).not.toBeInTheDocument();
	});

	it("WHEN another account's token arrives without a sign-out THEN the page starts over, and the same account's keeps it", () => {
		let mounts = 0;
		function CountsMounts() {
			const [mount] = useState(() => ++mounts);
			return <p>Mount {mount}</p>;
		}
		const first = viewer();
		const { store } = renderWithProviders(
			<RequireSession>
				<CountsMounts />
			</RequireSession>,
			{ preloadedState: signedInState(first) },
		);
		expect(screen.getByText('Mount 1')).toBeInTheDocument();

		act(() => {
			store.dispatch(signedIn({ ...first }));
		});
		expect(screen.getByText('Mount 1')).toBeInTheDocument();

		act(() => {
			store.dispatch(signedIn(viewer({ id: crypto.randomUUID() })));
		});
		expect(screen.getByText('Mount 2')).toBeInTheDocument();
		expect(router.replace).not.toHaveBeenCalled();
	});
});
