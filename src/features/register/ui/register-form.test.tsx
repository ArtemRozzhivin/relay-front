import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { initialSessionState } from '@/entities/session';

import { getAccessToken } from '@/shared/api';
import {
	apiUrl,
	fail,
	ok,
	server,
	sessionUrl,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import {
	API_ROUTES,
	NETWORK_ERROR_MESSAGE,
	ROUTING_PATH,
	SESSION_ROUTES,
} from '@/shared/config';

import { waitForCountdown } from '@/__tests__/async';
import { fakeAccessToken, relayUser } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { RegisterForm } from './register-form';

const router = vi.hoisted(() => ({
	replace: vi.fn<(href: string) => void>(),
	push: vi.fn<(href: string) => void>(),
}));

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

vi.mock('sonner', async (importOriginal) => ({
	...(await importOriginal<typeof import('sonner')>()),
	toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn() }),
}));

const REGISTER_URL = `${apiUrl}${API_ROUTES.AUTH.REGISTER}`;
const LOGIN_URL = `${sessionUrl}${SESSION_ROUTES.LOGIN}`;
const EMAIL = 'new.seller@example.com';
const PASSWORD = 'correct-horse';
const SIGN_IN_HREF = '/login?next=%2Fproducts';

const user = relayUser({ email: EMAIL });

function answerRegister(answer: () => Response | Promise<Response>) {
	const bodies: unknown[] = [];
	server.use(
		http.post(REGISTER_URL, async ({ request }) => {
			bodies.push(await request.json());
			return answer();
		}),
	);
	return bodies;
}

function answerSignIn(answer: () => Response | Promise<Response>) {
	const bodies: unknown[] = [];
	server.use(
		http.post(LOGIN_URL, async ({ request }) => {
			bodies.push(await request.json());
			return answer();
		}),
	);
	return bodies;
}

const registered = () => ok(user, { status: 201 });

function renderForm(next: string | null = ROUTING_PATH.PRODUCTS) {
	return renderWithProviders(
		<RegisterForm next={next} signInHref={SIGN_IN_HREF} />,
		{
			preloadedState: {
				session: { ...initialSessionState, status: 'signed-out' },
			},
		},
	);
}

function fillAndSubmit(email = EMAIL, password = PASSWORD) {
	fireEvent.change(screen.getByLabelText('Email'), {
		target: { value: email },
	});
	fireEvent.change(screen.getByLabelText('Password'), {
		target: { value: password },
	});
	fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
}

// What a screen reader reads at the moment focus lands on the field.
function recordFocusLandings(field: HTMLElement) {
	const landings: { invalid: string | null; description: string }[] = [];
	field.addEventListener('focusin', () => {
		const ids = field.getAttribute('aria-describedby')?.split(' ') ?? [];
		landings.push({
			invalid: field.getAttribute('aria-invalid'),
			description: ids
				.map((id) => document.getElementById(id)?.textContent)
				.join(' '),
		});
	});
	return landings;
}

afterEach(() => {
	router.replace.mockReset();
	router.push.mockReset();
	toastError.mockReset();
	vi.useRealTimers();
});

describe('RegisterForm', () => {
	it('WHEN register answers 201 and the sign-in succeeds THEN signed in and sent to next', async () => {
		const registers = answerRegister(registered);
		const accessToken = fakeAccessToken({ email: EMAIL });
		const signIns = answerSignIn(() =>
			HttpResponse.json({ accessToken, user }),
		);
		const { store } = renderForm(ROUTING_PATH.PRODUCTS);

		fillAndSubmit('  New.Seller@Example.com ');

		await waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.PRODUCTS,
			),
		);
		expect(registers).toStrictEqual([{ email: EMAIL, password: PASSWORD }]);
		expect(signIns).toStrictEqual([{ email: EMAIL, password: PASSWORD }]);
		expect(getAccessToken()).toBe(accessToken);
		expect(store.getState().session).toMatchObject({
			status: 'signed-in',
			viewer: { email: EMAIL, createdAt: user.createdAt },
		});
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the sign-in after register succeeds and next is unsafe THEN sent to /', async () => {
		answerRegister(registered);
		answerSignIn(() =>
			HttpResponse.json({ accessToken: fakeAccessToken(), user }),
		);
		renderForm('//evil.com');

		fillAndSubmit();

		await waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith('/'),
		);
	});

	it.each([
		[
			'429',
			() =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '30' },
				}),
		],
		['503', () => fail(503, 'SERVICE_UNAVAILABLE', 'Relay is not answering')],
		['no answer', () => HttpResponse.error()],
	])(
		'WHEN register answers 201 but the sign-in gets %s THEN sent to sign in with the email remembered, nothing retried',
		async (_label, answer) => {
			const registers = answerRegister(registered);
			const signIns = answerSignIn(answer);
			const { store } = renderForm();

			fillAndSubmit();

			await waitFor(() =>
				expect(router.replace).toHaveBeenCalledExactlyOnceWith(SIGN_IN_HREF),
			);
			expect(store.getState().session).toMatchObject({
				status: 'signed-out',
				rememberedEmail: EMAIL,
			});
			expect(getAccessToken()).toBeNull();
			expect(registers).toHaveLength(1);
			expect(signIns).toHaveLength(1);
			expect(screen.queryByRole('alert')).not.toBeInTheDocument();
			expect(toastError).not.toHaveBeenCalled();
		},
	);

	it('WHEN register answers 409 EMAIL_ALREADY_REGISTERED THEN the copy with a Sign in link, and no sign-in', async () => {
		answerRegister(() =>
			fail(409, 'EMAIL_ALREADY_REGISTERED', 'Email already registered'),
		);
		const signIns = answerSignIn(() => HttpResponse.json({}));
		const { store } = renderForm();

		fillAndSubmit();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(
			'An account with this email already exists. Sign in instead? Sign in',
		);
		expect(
			within(alert).getByRole('link', { name: 'Sign in' }),
		).toHaveAttribute('href', SIGN_IN_HREF);
		expect(signIns).toHaveLength(0);
		expect(store.getState().session.rememberedEmail).toBeNull();
		expect(router.replace).not.toHaveBeenCalled();
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN register answers 429 with Retry-After: 3600 THEN the wait in minutes, the button refusing presses for the hour but still in the Tab order, never retried', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		const user = userEvent.setup();
		const registers = answerRegister(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '3600' },
			}),
		);
		renderForm();

		fillAndSubmit();

		const alert = await screen.findByRole('alert');
		const button = screen.getByRole('button', { name: 'Create account' });
		expect(alert).toHaveTextContent(
			/^Too many requests — try again in 60 min\.$/,
		);
		expect(button).toHaveAttribute('aria-disabled', 'true');

		screen.getByLabelText('Password').focus();
		await user.tab();
		expect(button).toHaveFocus();
		await user.keyboard('{Enter}');
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(60_000));
		expect(alert).toHaveTextContent('Too many requests — try again in 59 min.');

		act(() => vi.advanceTimersByTime(3_600_000 - 60_000 - 119_000));
		expect(alert).toHaveTextContent('Too many requests — try again in 119 s.');
		expect(button).toHaveAttribute('aria-disabled', 'true');

		act(() => vi.advanceTimersByTime(119_000));
		expect(button).toHaveAttribute('aria-disabled', 'false');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.getByRole('status')).toHaveTextContent(
			'You can try again now.',
		);
		expect(registers).toHaveLength(1);
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN a registration pressed from the keyboard fails THEN the button is never disabled, so focus stays on it', async () => {
		const user = userEvent.setup();
		answerRegister(async () => {
			await delay(30);
			return fail(409, 'EMAIL_ALREADY_REGISTERED', 'Email already registered');
		});
		renderForm();
		await user.type(screen.getByLabelText('Email'), EMAIL);
		await user.type(screen.getByLabelText('Password'), PASSWORD);

		await user.tab();
		const button = screen.getByRole('button', { name: 'Create account' });
		expect(button).toHaveFocus();
		await user.keyboard('{Enter}');

		const pending = await screen.findByRole('button', {
			name: 'Creating your account…',
		});
		expect(pending).toBeEnabled();
		expect(pending).toHaveFocus();
		await screen.findByRole('alert');
		expect(button).toBeEnabled();
		expect(button).toHaveFocus();
	});

	it('WHEN register answers VALIDATION_FAILED with field details THEN each sits under its field', async () => {
		answerRegister(() =>
			fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
				details: ['email: Invalid email address'],
			}),
		);
		renderForm();

		fillAndSubmit();

		expect(await screen.findByText('Invalid email address')).toHaveAttribute(
			'id',
			'register-email-error',
		);
		expect(screen.getByLabelText('Email')).toHaveAttribute(
			'aria-invalid',
			'true',
		);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN register refuses the password (400 VALIDATION_FAILED) THEN focus lands on Password only once it is marked invalid and carries the message', async () => {
		answerRegister(() =>
			fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
				details: [
					'password: Too small: expected string to have >=8 characters',
				],
			}),
		);
		renderForm();
		const password = screen.getByLabelText('Password');
		const landings = recordFocusLandings(password);

		fillAndSubmit();

		await waitFor(() => expect(password).toHaveFocus());
		expect(landings).toStrictEqual([
			{
				invalid: 'true',
				description:
					'At least 8 characters. Too small: expected string to have >=8 characters',
			},
		]);
	});

	it('WHEN the password is too short THEN focus lands on Password only once it is marked invalid and described', async () => {
		renderForm();
		const password = screen.getByLabelText('Password');
		const landings = recordFocusLandings(password);

		fillAndSubmit(EMAIL, 'short');

		await waitFor(() => expect(password).toHaveFocus());
		expect(landings).toStrictEqual([
			{
				invalid: 'true',
				description:
					'At least 8 characters. Passwords have at least 8 characters.',
			},
		]);
	});

	it('WHEN VALIDATION_FAILED carries a detail without a known field THEN it shows above the button', async () => {
		answerRegister(() =>
			fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
				details: ['Unrecognized key: "role"'],
			}),
		);
		renderForm();

		fillAndSubmit();

		expect(await screen.findByRole('alert')).toHaveTextContent(
			/^Unrecognized key: "role"$/,
		);
	});

	it.each([
		['500 INTERNAL_ERROR', 500, 'INTERNAL_ERROR'],
		['403 FORBIDDEN', 403, 'FORBIDDEN'],
		['503 SERVICE_UNAVAILABLE', 503, 'SERVICE_UNAVAILABLE'],
	])(
		'WHEN register answers %s THEN the generic copy with its reference, no toast',
		async (_label, status, code) => {
			answerRegister(() => fail(status, code, 'Raw framework text'));
			renderForm();

			fillAndSubmit();

			expect(await screen.findByRole('alert')).toHaveTextContent(
				`Something went wrong. Reference: ${TEST_REQUEST_ID}`,
			);
			expect(toastError).not.toHaveBeenCalled();
		},
	);

	it('WHEN register gets no answer THEN one network toast and nothing repeated inline', async () => {
		const registers = answerRegister(() => HttpResponse.error());
		renderForm();

		fillAndSubmit();

		await waitFor(() =>
			expect(toastError).toHaveBeenCalledExactlyOnceWith(
				NETWORK_ERROR_MESSAGE,
				expect.anything(),
			),
		);
		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'Create account' }),
			).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(router.replace).not.toHaveBeenCalled();
		expect(registers).toHaveLength(1);
	});

	it('WHEN the fields are invalid THEN our copy under each and no request', async () => {
		renderForm();

		fillAndSubmit('seller@', 'short');

		expect(
			await screen.findByText('Enter a valid email address.'),
		).toBeInTheDocument();
		expect(
			screen.getByText('Passwords have at least 8 characters.'),
		).toBeInTheDocument();
		expect(screen.getByLabelText('Password')).toHaveAttribute(
			'aria-describedby',
			'register-password-hint register-password-error',
		);
	});

	it('WHEN a registration is under way THEN the button refuses presses: a second click or Enter sends nothing', async () => {
		const registers = answerRegister(async () => {
			await delay(30);
			return registered();
		});
		answerSignIn(() =>
			HttpResponse.json({ accessToken: fakeAccessToken(), user }),
		);
		renderForm();

		fillAndSubmit();
		const pending = await screen.findByRole('button', {
			name: 'Creating your account…',
		});
		expect(pending).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(pending);
		fireEvent.submit(screen.getByLabelText('Password'));

		await waitFor(() => expect(router.replace).toHaveBeenCalled());
		expect(registers).toHaveLength(1);
	});
});
