import type { ComponentType } from 'react';
import { act, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSignOut } from '@/features/sign-out';
import { recordSignOutOutcome } from '@/features/sign-out/model/incomplete-sign-out';

import { initialSessionState, type SessionEndReason } from '@/entities/session';

import { setAccessToken } from '@/shared/api';
import { server, sessionUrl } from '@/shared/api/msw';
import {
	ROUTING_PATH,
	SESSION_ENDED_MESSAGE,
	SESSION_ROUTES,
} from '@/shared/config';

import { fakeAccessToken } from '@/__tests__/fixtures';
import {
	renderHookWithProviders,
	renderWithProviders,
	signedInState,
} from '@/__tests__/test-utils';

import { LoginPage } from './login';

vi.mock('next/navigation', () => ({
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

function renderPage({
	endReason = null,
	next,
	Page = LoginPage,
}: {
	endReason?: SessionEndReason | null;
	next?: string;
	Page?: ComponentType;
} = {}) {
	return renderWithProviders(<Page />, {
		preloadedState: {
			session: { ...initialSessionState, status: 'signed-out', endReason },
		},
		searchParams: next === undefined ? undefined : { next },
	});
}

const INCOMPLETE_SIGN_OUT =
	"We couldn't finish signing you out on this device. Reconnect and sign out again.";

async function signOutWithLogoutAnswer(answer: () => Response) {
	setAccessToken(fakeAccessToken());
	server.use(http.post(`${sessionUrl}${SESSION_ROUTES.LOGOUT}`, answer));
	const { result, unmount } = renderHookWithProviders(() => useSignOut(), {
		preloadedState: signedInState(),
	});
	await act(() => result.current.signOut());
	unmount();
}

afterEach(() => {
	// A test that reloads leaves this page's copy of the warning behind.
	recordSignOutOutcome({ cookieCleared: true, revoked: true });
	window.sessionStorage.clear();
});

describe('LoginPage', () => {
	it('WHEN a visitor opens it THEN the heading, the form and a link to register', () => {
		renderPage();

		expect(
			screen.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		expect(screen.getByLabelText('Email')).toBeVisible();
		expect(screen.getByRole('link', { name: 'Create one' })).toHaveAttribute(
			'href',
			'/register',
		);
	});

	it('WHEN the session ended (expired) THEN the session-ended message is an alert, read out as it appears', () => {
		renderPage({ endReason: 'expired' });

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Your session has ended. Please sign in again.',
		);
	});

	it.each([
		['the user signed out in another tab', 'signed-out-elsewhere' as const],
		['nobody was signed in', null],
	])('WHEN %s THEN no message', (_label, endReason) => {
		renderPage({ endReason });

		expect(screen.queryByText(SESSION_ENDED_MESSAGE)).not.toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN next is set THEN the register link keeps it', () => {
		renderPage({ next: `${ROUTING_PATH.JOBS}?status=FAILED` });

		expect(screen.getByRole('link', { name: 'Create one' })).toHaveAttribute(
			'href',
			'/register?next=%2Fjobs%3Fstatus%3DFAILED',
		);
	});

	it.each([
		['a protocol-relative URL', '//evil.com'],
		['an absolute URL', 'https://evil.com'],
	])('WHEN next is %s THEN the register link drops it', (_label, next) => {
		renderPage({ next });

		expect(screen.getByRole('link', { name: 'Create one' })).toHaveAttribute(
			'href',
			'/register',
		);
	});

	it("WHEN the sign-out before it couldn't clear the cookie THEN a warning says to reconnect and sign out again, once", async () => {
		await signOutWithLogoutAnswer(() => HttpResponse.error());

		const first = renderPage();

		expect(screen.getByRole('alert')).toHaveTextContent(INCOMPLETE_SIGN_OUT);
		first.unmount();

		renderPage();
		expect(screen.queryByText(INCOMPLETE_SIGN_OUT)).not.toBeInTheDocument();
	});

	it("WHEN the tab reloaded after a sign-out that couldn't clear the cookie THEN /login shows the warning after the reload, once", async () => {
		await signOutWithLogoutAnswer(() => HttpResponse.error());

		vi.resetModules();
		// The reload's shell would read its own copy of the start-up context, which these providers don't set.
		const { LoginContent: ReloadedLoginContent } =
			await import('./login-content');
		const first = renderPage({ Page: ReloadedLoginContent });

		expect(screen.getByRole('alert')).toHaveTextContent(INCOMPLETE_SIGN_OUT);
		expect(window.sessionStorage.length).toBe(0);
		first.unmount();

		renderPage({ Page: ReloadedLoginContent });
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN the sign-out before it cleared the cookie THEN no warning', async () => {
		await signOutWithLogoutAnswer(
			() => new HttpResponse(null, { status: 204 }),
		);

		renderPage();

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.queryByText(INCOMPLETE_SIGN_OUT)).not.toBeInTheDocument();
	});
});
