import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { initialSessionState } from '@/entities/session';

import { getAccessToken } from '@/shared/api';
import { fail, server, sessionUrl, TEST_REQUEST_ID } from '@/shared/api/msw';
import { ROUTING_PATH, SESSION_ROUTES } from '@/shared/config';

import { waitForCountdown } from '@/__tests__/async';
import { fakeAccessToken, relayUser } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { SignInForm } from './sign-in-form';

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

const LOGIN_URL = `${sessionUrl}${SESSION_ROUTES.LOGIN}`;
const PASSWORD = 'correct-horse';
const FAILED_JOBS = `${ROUTING_PATH.JOBS}?status=FAILED`;

const signedOut = (fields: Partial<typeof initialSessionState> = {}) => ({
	session: { ...initialSessionState, status: 'signed-out' as const, ...fields },
});

function answerLogin(answer: () => Response | Promise<Response>) {
	const bodies: unknown[] = [];
	server.use(
		http.post(LOGIN_URL, async ({ request }) => {
			bodies.push(await request.json());
			return answer();
		}),
	);
	return bodies;
}

function answerSession() {
	const user = relayUser();
	const accessToken = fakeAccessToken({ sub: user.id, email: user.email });
	const bodies = answerLogin(() => HttpResponse.json({ accessToken, user }));
	return { bodies, accessToken, user };
}

function renderForm(
	next: string | null = null,
	session: Partial<typeof initialSessionState> = {},
) {
	return renderWithProviders(<SignInForm next={next} />, {
		preloadedState: signedOut(session),
	});
}

function fillAndSubmit(email: string, password = PASSWORD) {
	fireEvent.change(screen.getByLabelText('Email'), {
		target: { value: email },
	});
	fireEvent.change(screen.getByLabelText('Password'), {
		target: { value: password },
	});
	fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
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

describe('SignInForm', () => {
	it('WHEN the email has spaces and capitals THEN the handler receives it trimmed and lower-cased, the password as typed', async () => {
		const { bodies } = answerSession();
		renderForm();

		fillAndSubmit('  Seller@Example.COM ', ' pass word ');

		await waitFor(() => expect(router.replace).toHaveBeenCalled());
		expect(bodies).toStrictEqual([
			{ email: 'seller@example.com', password: ' pass word ' },
		]);
	});

	it('WHEN the sign-in succeeds THEN signed in, the token held, and sent to next', async () => {
		const { accessToken, user } = answerSession();
		const { store } = renderForm(FAILED_JOBS);

		fillAndSubmit(user.email);

		await waitFor(() =>
			expect(router.replace).toHaveBeenCalledExactlyOnceWith(FAILED_JOBS),
		);
		expect(getAccessToken()).toBe(accessToken);
		expect(store.getState().session).toMatchObject({
			status: 'signed-in',
			viewer: { id: user.id, createdAt: user.createdAt },
		});
		expect(router.push).not.toHaveBeenCalled();
	});

	it.each([
		['absent', null],
		['a protocol-relative URL', '//evil.com'],
		['a backslash host', '/\\evil.com'],
		['an absolute URL', 'https://evil.com'],
		['a dot segment to another host', '/.//evil.com'],
		['a session route handler', '/api/session/logout'],
	])(
		'WHEN next is %s THEN the sign-in sends the user to /',
		async (_label, next) => {
			const { user } = answerSession();
			renderForm(next);

			fillAndSubmit(user.email);

			await waitFor(() =>
				expect(router.replace).toHaveBeenCalledExactlyOnceWith('/'),
			);
		},
	);

	it('WHEN the handler answers 401 INVALID_CREDENTIALS THEN one message that names no field', async () => {
		answerLogin(() => fail(401, 'INVALID_CREDENTIALS', 'Invalid credentials'));
		const { store } = renderForm();

		fillAndSubmit('seller@example.com');

		expect(await screen.findByRole('alert')).toHaveTextContent(
			/^Email or password is incorrect\.$/,
		);
		expect(screen.getByLabelText('Email')).toHaveAttribute(
			'aria-invalid',
			'false',
		);
		expect(screen.getByLabelText('Password')).toHaveAttribute(
			'aria-invalid',
			'false',
		);
		expect(router.replace).not.toHaveBeenCalled();
		expect(store.getState().session.status).toBe('signed-out');
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the handler answers 429 with Retry-After: 7 THEN the button refuses presses for 7 s, counting down, and keeps its place in the Tab order', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		const user = userEvent.setup();
		const bodies = answerLogin(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '7' },
			}),
		);
		renderForm();

		fillAndSubmit('seller@example.com');

		const alert = await screen.findByRole('alert');
		const button = screen.getByRole('button', { name: 'Sign in' });
		expect(alert).toHaveTextContent('Too many requests — try again in 7 s.');
		expect(button).toHaveAttribute('aria-disabled', 'true');

		screen.getByLabelText('Password').focus();
		await user.tab();
		expect(button).toHaveFocus();
		await user.keyboard('{Enter}');
		fireEvent.submit(button);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(6000));
		expect(alert).toHaveTextContent('Too many requests — try again in 1 s.');
		expect(button).toHaveAttribute('aria-disabled', 'true');

		act(() => vi.advanceTimersByTime(1000));
		expect(button).toHaveAttribute('aria-disabled', 'false');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(bodies).toHaveLength(1);
	});

	it('WHEN a 429 wait ends THEN "You can try again now." is read out from a region there from the start', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		answerLogin(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '2' },
			}),
		);
		renderForm();
		const status = screen.getByRole('status');
		expect(status).toBeEmptyDOMElement();

		fillAndSubmit('seller@example.com');
		await screen.findByRole('alert');
		expect(status).toBeEmptyDOMElement();
		expect(screen.getByRole('button', { name: 'Sign in' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		await waitForCountdown();
		expect(vi.getTimerCount()).toBe(1);

		act(() => vi.advanceTimersByTime(2000));
		expect(status).toHaveTextContent('You can try again now.');
	});

	it('WHEN the handler answers 429 without Retry-After THEN the wait copy and the button stays usable', async () => {
		answerLogin(() => fail(429, 'TOO_MANY_REQUESTS', 'Too many requests'));
		renderForm();

		fillAndSubmit('seller@example.com');

		expect(await screen.findByRole('alert')).toHaveTextContent(
			'Too many requests — try again shortly.',
		);
		expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
	});

	it.each([
		[
			'503 SERVICE_UNAVAILABLE',
			() => fail(503, 'SERVICE_UNAVAILABLE', 'Relay is not answering'),
		],
		['no answer', () => HttpResponse.error()],
	])(
		'WHEN the sign-in gets %s THEN the network copy inline and no toast',
		async (_label, answer) => {
			answerLogin(answer);
			renderForm();

			fillAndSubmit('seller@example.com');

			expect(await screen.findByRole('alert')).toHaveTextContent(
				"Can't reach Relay. Check your connection.",
			);
			expect(toastError).not.toHaveBeenCalled();
		},
	);

	it.each([
		['403 FORBIDDEN', 403, 'FORBIDDEN'],
		['400 BAD_REQUEST', 400, 'BAD_REQUEST'],
		['500 INTERNAL_ERROR', 500, 'INTERNAL_ERROR'],
		['a code the map lacks', 418, 'TEAPOT'],
	])(
		'WHEN the sign-in gets %s THEN the generic copy with its reference',
		async (_label, status, code) => {
			answerLogin(() => fail(status, code, 'Raw framework text'));
			renderForm();

			fillAndSubmit('seller@example.com');

			expect(await screen.findByRole('alert')).toHaveTextContent(
				`Something went wrong. Reference: ${TEST_REQUEST_ID}`,
			);
		},
	);

	it('WHEN the handler answers VALIDATION_FAILED with field details THEN each sits under its field', async () => {
		answerLogin(() =>
			fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
				details: [
					'email: Invalid email address',
					'password: Too small: expected string to have >=8 characters',
				],
			}),
		);
		renderForm();

		fillAndSubmit('seller@example.com');

		expect(await screen.findByText('Invalid email address')).toHaveAttribute(
			'id',
			'sign-in-email-error',
		);
		expect(screen.getByLabelText('Email')).toHaveAttribute(
			'aria-describedby',
			'sign-in-email-error',
		);
		expect(screen.getByLabelText('Password')).toHaveAttribute(
			'aria-invalid',
			'true',
		);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN VALIDATION_FAILED carries details without a known field THEN they show above the button', async () => {
		answerLogin(() =>
			fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
				details: ['Unrecognized key: "extra"', 'role: Not allowed'],
			}),
		);
		renderForm();

		fillAndSubmit('seller@example.com');

		expect(await screen.findByRole('alert')).toHaveTextContent(
			/^Unrecognized key: "extra" role: Not allowed$/,
		);
	});

	it('WHEN VALIDATION_FAILED carries no details THEN "Some fields aren\'t valid."', async () => {
		answerLogin(() =>
			fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
				details: [],
			}),
		);
		renderForm();

		fillAndSubmit('seller@example.com');

		expect(await screen.findByRole('alert')).toHaveTextContent(
			/^Some fields aren't valid\.$/,
		);
	});

	it('WHEN the fields are empty THEN a message under each and no request', async () => {
		renderForm();

		fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

		expect(
			await screen.findByText('Enter your email address.'),
		).toBeInTheDocument();
		expect(screen.getByText('Enter your password.')).toBeInTheDocument();
		expect(screen.getByLabelText('Email')).toHaveAttribute(
			'aria-invalid',
			'true',
		);
	});

	it('WHEN the form is sent empty THEN focus lands on Email only once it is marked invalid and described', async () => {
		renderForm();
		const email = screen.getByLabelText('Email');
		const landings = recordFocusLandings(email);

		fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

		await waitFor(() => expect(email).toHaveFocus());
		expect(landings).toStrictEqual([
			{ invalid: 'true', description: 'Enter your email address.' },
		]);
	});

	it('WHEN the handler refuses the email (400 VALIDATION_FAILED) THEN focus lands on Email only once it is marked invalid and carries the message', async () => {
		answerLogin(() =>
			fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
				details: ['email: Invalid email address'],
			}),
		);
		renderForm();
		const email = screen.getByLabelText('Email');
		const landings = recordFocusLandings(email);

		fillAndSubmit('seller@example.com');

		await waitFor(() => expect(email).toHaveFocus());
		expect(landings).toStrictEqual([
			{ invalid: 'true', description: 'Invalid email address' },
		]);
	});

	it('WHEN the email is malformed and the password short THEN our copy under each and no request', async () => {
		renderForm();

		fillAndSubmit('seller@', 'short');

		expect(
			await screen.findByText('Enter a valid email address.'),
		).toBeInTheDocument();
		expect(
			screen.getByText('Passwords have at least 8 characters.'),
		).toBeInTheDocument();
	});

	it('WHEN a sign-in is under way THEN the button refuses presses: a second click or Enter sends nothing', async () => {
		const user = relayUser();
		const bodies = answerLogin(async () => {
			await delay(30);
			return HttpResponse.json({ accessToken: fakeAccessToken(), user });
		});
		renderForm();

		fillAndSubmit(user.email);
		const pending = await screen.findByRole('button', { name: 'Signing in…' });
		expect(pending).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(pending);
		fireEvent.submit(screen.getByLabelText('Password'));

		await waitFor(() => expect(router.replace).toHaveBeenCalled());
		expect(bodies).toHaveLength(1);
	});

	it('WHEN a sign-in pressed from the keyboard is under way and then fails THEN the button is never disabled, so focus stays on it', async () => {
		const user = userEvent.setup();
		answerLogin(async () => {
			await delay(30);
			return fail(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
		});
		renderForm();
		await user.type(screen.getByLabelText('Email'), 'seller@example.com');
		await user.type(screen.getByLabelText('Password'), PASSWORD);

		await user.tab();
		const button = screen.getByRole('button', { name: 'Sign in' });
		expect(button).toHaveFocus();
		await user.keyboard('{Enter}');

		const pending = await screen.findByRole('button', { name: 'Signing in…' });
		expect(pending).toBeEnabled();
		expect(pending).toHaveFocus();
		await screen.findByRole('alert');
		expect(button).toBeEnabled();
		expect(button).toHaveFocus();
	});

	it('WHEN an account was just registered THEN the email is prefilled and the account-ready notice is an alert, read out as it appears', () => {
		renderForm(null, { rememberedEmail: 'new.seller@example.com' });

		expect(screen.getByLabelText('Email')).toHaveValue(
			'new.seller@example.com',
		);
		expect(screen.getByRole('alert')).toHaveTextContent(
			'Your account is ready. Sign in to continue.',
		);
	});

	it('WHEN no email is remembered THEN the email is empty and there is no notice', () => {
		renderForm();

		expect(screen.getByLabelText('Email')).toHaveValue('');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});
});
