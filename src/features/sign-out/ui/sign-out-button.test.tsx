import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getAccessToken, setAccessToken } from '@/shared/api';
import { fail, server, sessionUrl } from '@/shared/api/msw';
import { ROUTING_PATH, SESSION_ROUTES } from '@/shared/config';

import { fakeAccessToken } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import {
	INCOMPLETE_SIGN_OUT_MESSAGE,
	SIGN_OUT_EXPLANATION,
	SIGN_OUT_LABEL,
	SIGN_OUT_PENDING_LABEL,
	UNREVOKED_SIGN_OUT_MESSAGE,
} from '../config';
import { IncompleteSignOutNotice } from './incomplete-sign-out-notice';
import { SignOutButton } from './sign-out-button';

const events = vi.hoisted((): string[] => []);

const router = vi.hoisted(() => ({
	replace: vi.fn((href: string) => {
		events.push(`replace ${href}`);
	}),
	push: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

const LOGOUT_URL = `${sessionUrl}${SESSION_ROUTES.LOGOUT}`;

function answerLogout(
	answer: () => Response | Promise<Response> = () =>
		new HttpResponse(null, { status: 204 }),
): (string | null)[] {
	const authorizations: (string | null)[] = [];
	server.use(
		http.post(LOGOUT_URL, ({ request }) => {
			events.push('logout');
			authorizations.push(request.headers.get('Authorization'));
			return answer();
		}),
	);
	return authorizations;
}

function renderButton() {
	return renderWithProviders(
		<>
			<SignOutButton />
			<IncompleteSignOutNotice />
		</>,
		{ preloadedState: signedInState() },
	);
}

const signOutButton = () =>
	screen.getByRole('button', { name: SIGN_OUT_LABEL });

afterEach(() => {
	events.length = 0;
	router.replace.mockClear();
	router.push.mockClear();
});

describe('SignOutButton', () => {
	it('WHEN rendered THEN it reads "Sign out (all devices)" and says other devices follow within 15 minutes', () => {
		renderButton();

		expect(signOutButton()).toBeEnabled();
		expect(signOutButton()).toHaveAccessibleDescription(SIGN_OUT_EXPLANATION);
		expect(screen.getByText(SIGN_OUT_EXPLANATION)).toBeVisible();
	});

	it('WHEN clicked THEN the logout is sent with the token, the browser is signed out, then it goes to /login', async () => {
		const token = fakeAccessToken();
		setAccessToken(token);
		const authorizations = answerLogout();
		const { store } = renderButton();

		fireEvent.click(signOutButton());

		await waitFor(() => expect(router.replace).toHaveBeenCalled());
		expect(events).toStrictEqual(['logout', `replace ${ROUTING_PATH.LOGIN}`]);
		expect(router.replace).toHaveBeenCalledExactlyOnceWith(ROUTING_PATH.LOGIN);
		expect(authorizations).toStrictEqual([`Bearer ${token}`]);
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session.status).toBe('signed-out');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN the sign-out is under way THEN the button reads "Signing out…", keeps focus and ignores a press or Enter until it ends', async () => {
		setAccessToken(fakeAccessToken());
		let answer!: () => void;
		const authorizations = answerLogout(async () => {
			await new Promise<void>((resolve) => {
				answer = resolve;
			});
			return new HttpResponse(null, { status: 204 });
		});
		const user = userEvent.setup();
		renderButton();

		await user.click(signOutButton());

		const pending = await screen.findByRole('button', {
			name: SIGN_OUT_PENDING_LABEL,
		});
		expect(pending).toHaveAttribute('aria-disabled', 'true');
		expect(pending).toBeEnabled();
		expect(pending).toHaveFocus();
		await user.click(pending);
		await user.keyboard('{Enter}');
		expect(pending).toHaveFocus();
		expect(authorizations).toHaveLength(1);
		expect(router.replace).not.toHaveBeenCalled();

		await act(async () => answer());
		await waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.LOGIN,
			),
		);
	});

	it('WHEN clicked twice before it re-renders disabled THEN one logout is sent', async () => {
		setAccessToken(fakeAccessToken());
		const authorizations = answerLogout(async () => {
			await delay(20);
			return new HttpResponse(null, { status: 204 });
		});
		renderButton();
		const button = signOutButton();

		act(() => {
			button.click();
			button.click();
		});

		await waitFor(() => expect(router.replace).toHaveBeenCalledOnce());
		expect(authorizations).toHaveLength(1);
	});

	it("WHEN two sign-out controls are clicked at once THEN both read 'Signing out…' aria-disabled, one logout is sent, and no warning when it answers 204", async () => {
		setAccessToken(fakeAccessToken());
		let answer!: () => void;
		const authorizations: (string | null)[] = [];
		server.use(
			// As the handler does: with no Bearer and the cookie already cleared it revokes nothing.
			http.post(LOGOUT_URL, async ({ request }) => {
				const authorization = request.headers.get('Authorization');
				authorizations.push(authorization);
				if (authorization === null) {
					return HttpResponse.json({ revoked: false });
				}

				await new Promise<void>((resolve) => {
					answer = resolve;
				});
				return new HttpResponse(null, { status: 204 });
			}),
		);
		renderWithProviders(
			<>
				<SignOutButton />
				<SignOutButton />
				<IncompleteSignOutNotice />
			</>,
			{ preloadedState: signedInState() },
		);
		const [first, second] = screen.getAllByRole('button', {
			name: SIGN_OUT_LABEL,
		});

		act(() => {
			first!.click();
			second!.click();
		});
		await waitFor(() => expect(authorizations).toHaveLength(1));

		const pending = screen.getAllByRole('button', {
			name: SIGN_OUT_PENDING_LABEL,
		});
		expect(pending).toHaveLength(2);
		for (const button of pending) {
			expect(button).toHaveAttribute('aria-disabled', 'true');
		}
		fireEvent.click(second!);

		await act(async () => answer());
		await waitFor(() => expect(router.replace).toHaveBeenCalledOnce());
		await act(() => delay(20));

		expect(authorizations).toHaveLength(1);
		expect(authorizations[0]).toMatch(/^Bearer /);
		expect(router.replace).toHaveBeenCalledExactlyOnceWith(ROUTING_PATH.LOGIN);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it.each<[string, () => Response]>([
		['gets no answer', () => HttpResponse.error()],
		['fails with 500', () => fail(500, 'INTERNAL_ERROR', 'Boom')],
	])(
		'WHEN the logout %s THEN the browser is signed out, it goes to /login and the warning to sign out again shows',
		async (_label, answer) => {
			setAccessToken(fakeAccessToken());
			answerLogout(answer);
			const { store } = renderButton();

			fireEvent.click(signOutButton());

			expect(await screen.findByRole('alert')).toHaveTextContent(
				INCOMPLETE_SIGN_OUT_MESSAGE,
			);
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.LOGIN,
			);
			expect(store.getState().session.status).toBe('signed-out');
			expect(getAccessToken()).toBeNull();
		},
	);

	it("WHEN the handler clears the cookie but couldn't revoke the other sessions THEN it goes to /login and says the other devices are still signed in", async () => {
		setAccessToken(fakeAccessToken());
		answerLogout(() => HttpResponse.json({ revoked: false }));
		const { store } = renderButton();

		fireEvent.click(signOutButton());

		expect(await screen.findByRole('alert')).toHaveTextContent(
			UNREVOKED_SIGN_OUT_MESSAGE,
		);
		expect(router.replace).toHaveBeenCalledExactlyOnceWith(ROUTING_PATH.LOGIN);
		expect(store.getState().session.status).toBe('signed-out');
	});
});
