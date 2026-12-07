import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { initialSessionState } from '@/entities/session';

import { apiUrl, fail, ok, server, sessionUrl } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH, SESSION_ROUTES } from '@/shared/config';

import { relayUser } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { RegisterPage } from './register';

const router = vi.hoisted(() => ({
	replace: vi.fn<(href: string) => void>(),
	push: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

const EMAIL = 'new.seller@example.com';

function renderPage(next?: string) {
	return renderWithProviders(<RegisterPage />, {
		preloadedState: {
			session: { ...initialSessionState, status: 'signed-out' },
		},
		searchParams: next === undefined ? undefined : { next },
	});
}

afterEach(() => {
	router.replace.mockReset();
	router.push.mockReset();
});

describe('RegisterPage', () => {
	it('WHEN a visitor opens it THEN the heading, the form and a link to sign in', () => {
		renderPage();

		expect(
			screen.getByRole('heading', { level: 1, name: 'Create an account' }),
		).toBeVisible();
		expect(screen.getByLabelText('Email')).toBeVisible();
		expect(screen.getByText('At least 8 characters.')).toBeVisible();
		expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
			'href',
			'/login',
		);
	});

	it('WHEN next is set THEN the sign-in link keeps it', () => {
		renderPage('/failed?type=AI_ENRICH');

		expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
			'href',
			'/login?next=%2Ffailed%3Ftype%3DAI_ENRICH',
		);
	});

	it('WHEN next is unsafe THEN the sign-in link drops it', () => {
		renderPage('//evil.com');

		expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
			'href',
			'/login',
		);
	});

	it('WHEN register answers 201 and the sign-in gets 429 THEN sent to /login with next kept and the email remembered', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.AUTH.REGISTER}`, () =>
				ok(relayUser({ email: EMAIL }), { status: 201 }),
			),
			http.post(`${sessionUrl}${SESSION_ROUTES.LOGIN}`, () =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '30' },
				}),
			),
		);
		const { store } = renderPage(ROUTING_PATH.JOBS);

		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: EMAIL },
		});
		fireEvent.change(screen.getByLabelText('Password'), {
			target: { value: 'correct-horse' },
		});
		fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

		await waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(
				'/login?next=%2Fjobs',
			),
		);
		expect(store.getState().session.rememberedEmail).toBe(EMAIL);
	});
});
