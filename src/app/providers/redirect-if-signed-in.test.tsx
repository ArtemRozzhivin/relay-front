import { act, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { initialSessionState, signedIn } from '@/entities/session';

import { getAccessToken, setAccessToken } from '@/shared/api';
import { fail, server, sessionUrl } from '@/shared/api/msw';
import { ROUTING_PATH, SESSION_ROUTES } from '@/shared/config';

import { fakeAccessToken, signedInAnswer, viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { RedirectIfSignedIn } from './redirect-if-signed-in';

const REFRESH_URL = `${sessionUrl}${SESSION_ROUTES.REFRESH}`;
const JOB_PAGE = '/jobs/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

const router = vi.hoisted(() => ({
	replace: vi.fn<(href: string) => void>(),
	push: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

const signedOutState = {
	session: { ...initialSessionState, status: 'signed-out' as const },
};

function renderSignIn(options: Parameters<typeof renderWithProviders>[1]) {
	return renderWithProviders(
		<RedirectIfSignedIn>
			<button type="button">Sign in</button>
		</RedirectIfSignedIn>,
		options,
	);
}

function serveRefresh(answer: () => Response) {
	const calls = { count: 0 };
	server.use(
		http.post(REFRESH_URL, () => {
			calls.count += 1;
			return answer();
		}),
	);
	return calls;
}

afterEach(() => {
	router.replace.mockReset();
	router.push.mockReset();
});

describe('RedirectIfSignedIn', () => {
	it('WHEN the visitor is signed out THEN the sign-in page renders and nobody is redirected', () => {
		renderSignIn({
			preloadedState: signedOutState,
			searchParams: { next: ROUTING_PATH.JOBS },
		});

		expect(screen.getByRole('button', { name: 'Sign in' })).toBeVisible();
		expect(router.replace).not.toHaveBeenCalled();
	});

	it('WHEN a signed-in tab arrives with a safe next and the cookie is live THEN one refresh, then it is sent there and the form never renders', async () => {
		const refresh = serveRefresh(() => HttpResponse.json(signedInAnswer()));
		renderSignIn({
			preloadedState: signedInState(),
			searchParams: { next: '/failed?type=AI_ENRICH' },
		});

		expect(router.replace).not.toHaveBeenCalled();
		await vi.waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(
				'/failed?type=AI_ENRICH',
			),
		);
		expect(refresh.count).toBe(1);
		expect(router.push).not.toHaveBeenCalled();
		expect(
			screen.queryByRole('button', { name: 'Sign in' }),
		).not.toBeInTheDocument();
	});

	it('WHEN a signed-in tab arrives with a safe next and the cookie is gone THEN the session ends as expired and the form shows, with no bounce back to next', async () => {
		setAccessToken(fakeAccessToken());
		const refresh = serveRefresh(() =>
			fail(401, 'INVALID_REFRESH_TOKEN', 'No refresh cookie'),
		);
		const { store } = renderSignIn({
			preloadedState: signedInState(),
			searchParams: { next: JOB_PAGE },
		});

		expect(
			await screen.findByRole('button', { name: 'Sign in' }),
		).toBeVisible();
		expect(refresh.count).toBe(1);
		expect(router.replace).not.toHaveBeenCalled();
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session).toMatchObject({
			status: 'signed-out',
			endReason: 'expired',
		});
	});

	it("WHEN the cookie check can't get an answer THEN the tab is still sent to next", async () => {
		serveRefresh(() =>
			fail(503, 'SERVICE_UNAVAILABLE', 'The API did not answer'),
		);
		renderSignIn({
			preloadedState: signedInState(),
			searchParams: { next: JOB_PAGE },
		});

		await vi.waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(JOB_PAGE),
		);
	});

	it('WHEN a signed-in user opens it without next THEN they are sent to / at once, with no refresh', () => {
		renderSignIn({ preloadedState: signedInState() });

		expect(router.replace).toHaveBeenCalledExactlyOnceWith('/');
	});

	it.each([
		['a protocol-relative URL', '//evil.com'],
		['a backslash host', '/\\evil.com'],
		['an absolute URL', 'https://evil.com'],
		['a session route handler', '/api/session/logout'],
	])(
		'WHEN a signed-in user opens it with next as %s THEN they are sent to /',
		(_label, next) => {
			renderSignIn({ preloadedState: signedInState(), searchParams: { next } });

			expect(router.replace).toHaveBeenCalledExactlyOnceWith('/');
		},
	);

	it('WHEN the visitor signs in on the page THEN they are sent to next, with no refresh', () => {
		const { store } = renderSignIn({
			preloadedState: signedOutState,
			searchParams: { next: ROUTING_PATH.PRODUCTS },
		});
		expect(router.replace).not.toHaveBeenCalled();

		act(() => {
			store.dispatch(signedIn(viewer()));
		});

		expect(router.replace).toHaveBeenCalledExactlyOnceWith(
			ROUTING_PATH.PRODUCTS,
		);
	});
});
