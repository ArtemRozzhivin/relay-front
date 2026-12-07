import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { signedIn } from '@/entities/session';

import { getAccessToken, setAccessToken } from '@/shared/api';
import { server, sessionUrl } from '@/shared/api/msw';
import { ROUTING_PATH, SESSION_ROUTES } from '@/shared/config';

import { adminViewer, fakeAccessToken, viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { AccountPage } from './account';

const router = vi.hoisted(() => ({
	replace: vi.fn<(href: string) => void>(),
	push: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

const LOGOUT_URL = `${sessionUrl}${SESSION_ROUTES.LOGOUT}`;

const SIGN_OUT_EXPLANATION =
	'Ends your session here and on every other device. Other devices are signed out within 15 minutes.';

const ROLE_CHANGE_NOTE =
	'A change to your role shows here after your session next renews (within 15 minutes) or the next time you sign in.';

function renderPage(who = viewer()) {
	return renderWithProviders(<AccountPage />, {
		preloadedState: signedInState(who),
	});
}

function shownDetails(): Record<string, string> {
	const region = screen.getByRole('region', { name: 'Your details' });
	const terms = within(region).getAllByRole('term');
	const definitions = within(region).getAllByRole('definition');

	return Object.fromEntries(
		terms.map((term, index) => [
			term.textContent,
			definitions[index]?.textContent,
		]),
	);
}

const signOutButton = () =>
	screen.getByRole('button', { name: 'Sign out (all devices)' });

afterEach(() => {
	router.replace.mockClear();
	router.push.mockClear();
});

describe('AccountPage', () => {
	it('WHEN the session came from a reload (no createdAt) THEN it shows the email and the role, and no "Member since"', () => {
		renderPage(viewer({ email: 'seller@example.com' }));

		expect(
			screen.getByRole('heading', { level: 1, name: 'Account' }),
		).toBeVisible();
		expect(shownDetails()).toStrictEqual({
			Email: 'seller@example.com',
			Role: 'User',
		});
		expect(screen.queryByText('Member since')).not.toBeInTheDocument();
	});

	it('WHEN the session came from a sign-in in this tab (createdAt known) THEN "Member since" shows its date', () => {
		const createdAt = '2026-11-20T12:00:00.000Z';
		renderPage(viewer({ createdAt }));

		expect(shownDetails()).toStrictEqual({
			Email: 'seller@example.com',
			Role: 'User',
			'Member since': 'Nov 20, 2026',
		});
		expect(screen.getByText('Nov 20, 2026')).toHaveAttribute(
			'dateTime',
			createdAt,
		);
	});

	it('WHEN the viewer is an admin THEN the role reads Admin', () => {
		renderPage(adminViewer());

		expect(shownDetails()).toMatchObject({
			Email: 'operator@example.com',
			Role: 'Admin',
		});
	});

	it('WHEN opened THEN it says a role change shows after the next renewal or sign-in', () => {
		renderPage();

		expect(screen.getByText(ROLE_CHANGE_NOTE)).toBeVisible();
	});

	it('WHEN a renewal brings a changed role THEN the page shows it, keeping the email and createdAt', () => {
		const createdAt = '2026-11-20T12:00:00.000Z';
		const { store } = renderPage(viewer({ createdAt }));

		act(() => {
			store.dispatch(signedIn(viewer({ role: 'ADMIN' })));
		});

		expect(shownDetails()).toStrictEqual({
			Email: 'seller@example.com',
			Role: 'Admin',
			'Member since': 'Nov 20, 2026',
		});
	});

	it('WHEN opened THEN the only control is "Sign out (all devices)": no password, email or deletion controls', () => {
		renderPage();

		expect(screen.getAllByRole('button')).toStrictEqual([signOutButton()]);
		expect(screen.queryAllByRole('textbox')).toHaveLength(0);
		expect(screen.queryAllByRole('link')).toHaveLength(0);
		expect(
			screen.queryByText(/password|delete|change (your )?email/i),
		).not.toBeInTheDocument();
	});

	it('WHEN opened THEN "Sign out (all devices)" carries the explanation that other devices follow within 15 minutes', () => {
		renderPage();

		const signOut = screen.getByRole('region', { name: 'Sign out' });
		expect(within(signOut).getByRole('button')).toBe(signOutButton());
		expect(signOutButton()).toBeEnabled();
		expect(signOutButton()).toHaveAccessibleDescription(SIGN_OUT_EXPLANATION);
	});

	it('WHEN "Sign out (all devices)" is pressed THEN the logout is sent with the token, the browser is signed out, then it goes to /login', async () => {
		const user = userEvent.setup();
		const token = fakeAccessToken();
		setAccessToken(token);
		const authorizations: (string | null)[] = [];
		server.use(
			http.post(LOGOUT_URL, ({ request }) => {
				authorizations.push(request.headers.get('Authorization'));
				return new HttpResponse(null, { status: 204 });
			}),
		);
		const { store } = renderPage();

		await user.click(signOutButton());

		await waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.LOGIN,
			),
		);
		expect(authorizations).toStrictEqual([`Bearer ${token}`]);
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session.status).toBe('signed-out');
	});

	it('WHEN nobody is signed in THEN nothing renders', () => {
		const { container } = renderWithProviders(<AccountPage />);

		expect(container).toBeEmptyDOMElement();
	});
});
