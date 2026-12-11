import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getAccessToken, setAccessToken } from '@/shared/api';
import { server, sessionUrl } from '@/shared/api/msw';
import { ROUTING_PATH, SESSION_ROUTES } from '@/shared/config';

import { adminViewer, fakeAccessToken, viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { UserMenu } from './user-menu';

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

async function openMenu(who = viewer()) {
	const user = userEvent.setup();
	const rendered = renderWithProviders(<UserMenu />, {
		preloadedState: signedInState(who),
	});
	await user.click(screen.getByRole('button', { name: who.email }));
	await screen.findByRole('menu');
	return { user, ...rendered };
}

const signOutItem = () =>
	screen.getByRole('menuitem', { name: 'Sign out (all devices)' });

afterEach(() => {
	events.length = 0;
	router.replace.mockClear();
	router.push.mockClear();
});

describe('UserMenu', () => {
	it('WHEN opened THEN it shows the email, the role, a link to Account and "Sign out (all devices)" with its explanation', async () => {
		const me = viewer({ email: 'seller@example.com' });
		await openMenu(me);

		const menu = screen.getByRole('menu');
		expect(menu).toHaveTextContent('seller@example.com');
		expect(menu).toHaveTextContent('User');
		expect(screen.getByRole('menuitem', { name: 'Account' })).toHaveAttribute(
			'href',
			ROUTING_PATH.SETTINGS.ROOT,
		);
		expect(signOutItem()).toHaveAccessibleDescription(
			'Ends your session here and on every other device. Other devices are signed out within 15 minutes.',
		);
	});

	it('WHEN the screen is narrower than sm THEN the trigger shows only its icons, and the email stays its name', () => {
		const email = 'a.very.long.address.for.testing@example.com';
		renderWithProviders(<UserMenu />, {
			preloadedState: signedInState(viewer({ email })),
		});

		const trigger = screen.getByRole('button', { name: email });
		expect(within(trigger).getByText(email)).toHaveClass(
			'max-sm:sr-only',
			'max-w-48',
			'truncate',
		);
	});

	it('WHEN the viewer is an admin THEN the role reads Admin', async () => {
		await openMenu(adminViewer());

		expect(screen.getByRole('menu')).toHaveTextContent('Admin');
	});

	it('WHEN nobody is signed in THEN nothing renders', () => {
		const { container } = renderWithProviders(<UserMenu />);

		expect(container).toBeEmptyDOMElement();
	});

	it('WHEN "Sign out (all devices)" is chosen THEN the logout is sent, the browser is signed out, then it goes to /login', async () => {
		const token = fakeAccessToken();
		setAccessToken(token);
		const authorizations = answerLogout();
		const { user, store } = await openMenu();

		await user.click(signOutItem());

		await waitFor(() => expect(router.replace).toHaveBeenCalled());
		expect(events).toStrictEqual(['logout', `replace ${ROUTING_PATH.LOGIN}`]);
		expect(authorizations).toStrictEqual([`Bearer ${token}`]);
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session.status).toBe('signed-out');
	});

	it('WHEN the sign-out is under way THEN the menu stays open and the item is disabled, reading "Signing out…"', async () => {
		setAccessToken(fakeAccessToken());
		answerLogout(async () => {
			await delay(50);
			return new HttpResponse(null, { status: 204 });
		});
		const { user } = await openMenu();

		await user.click(signOutItem());

		const pending = await screen.findByRole('menuitem', {
			name: 'Signing out…',
		});
		expect(pending).toHaveAttribute('aria-disabled', 'true');
		expect(router.replace).not.toHaveBeenCalled();
		await waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.LOGIN,
			),
		);
	});
});
