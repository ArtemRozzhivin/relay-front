import { act, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { initialSessionState, signedIn } from '@/entities/session';

import { server, sessionUrl } from '@/shared/api/msw';
import { ROUTING_PATH, SESSION_ROUTES } from '@/shared/config';

import { signedInAnswer, viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { RedirectIfSignedIn } from './redirect-if-signed-in';

const REFRESH_URL = `${sessionUrl}${SESSION_ROUTES.REFRESH}`;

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

function countRefreshes() {
	const calls = { count: 0 };
	server.use(
		http.post(REFRESH_URL, () => {
			calls.count += 1;
			return HttpResponse.json(signedInAnswer());
		}),
	);
	return calls;
}

const settle = () => new Promise<void>((done) => setTimeout(done, 20));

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

	it('WHEN a signed-in tab arrives with a safe next THEN it is sent there at once, with no refresh, and the form never renders', async () => {
		const refresh = countRefreshes();
		renderSignIn({
			preloadedState: signedInState(),
			searchParams: { next: '/failed?type=AI_ENRICH' },
		});

		expect(router.replace).toHaveBeenCalledExactlyOnceWith(
			'/failed?type=AI_ENRICH',
		);
		expect(router.push).not.toHaveBeenCalled();
		expect(
			screen.queryByRole('button', { name: 'Sign in' }),
		).not.toBeInTheDocument();
		await settle();
		expect(refresh.count).toBe(0);
	});

	it('WHEN a signed-in user opens it without next THEN they are sent to /', () => {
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

	it('WHEN the visitor signs in on the page THEN they are sent to next', () => {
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
