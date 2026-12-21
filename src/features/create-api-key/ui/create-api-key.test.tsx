import type { JSX } from 'react';
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useGetApiKeys } from '@/entities/api-key';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES, ROUTING_PATH } from '@/shared/config';
import { toast } from '@/shared/ui';

import {
	answerBilling,
	answerList,
	keyBilling,
	spyOnOutputs,
	TOAST_METHODS,
} from '@/__tests__/api-keys';
import { deferred, settle, waitForCountdown } from '@/__tests__/async';
import { apiKey, createdApiKey } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { CreateApiKey } from './create-api-key';

const LIST_URL = `${apiUrl}${API_ROUTES.API_KEYS.LIST}`;
const CREATE_URL = `${apiUrl}${API_ROUTES.API_KEYS.CREATE}`;

const REVOKED = apiKey({
	name: 'Old sync',
	revokedAt: '2026-11-30T08:00:00.000Z',
});
const ACTIVE = apiKey({ name: 'Warehouse' });
const CREATED_AS_LISTED = apiKey({ name: 'Shop sync', scopes: ['read'] });
const CREATED = createdApiKey(CREATED_AS_LISTED);
const SECRET = CREATED.key;

const OFF = apiKey({
	name: 'Spare sync',
	disabledAt: '2026-12-10T09:00:00.000Z',
});

const FREE_FULL_HINT =
	'Your Free plan allows 1 API key. Revoke one, or upgrade for 5.';
const PRO_FULL_HINT =
	'Your Pro plan allows 5 API keys. Revoke one to make another.';
const FULL_MESSAGE =
	'The Free plan allows one API key; revoke it to make another';

function KeyNames(): JSX.Element {
	const { apiKeys } = useGetApiKeys();
	return (
		<ul aria-label="Keys">
			{apiKeys?.map((key) => (
				<li key={key.id}>{key.name}</li>
			))}
		</ul>
	);
}

function renderScreen() {
	const user = userEvent.setup();
	const rendered = renderWithProviders(
		<>
			<CreateApiKey />
			<KeyNames />
		</>,
	);
	return { user, ...rendered };
}

function answerCreate(respond: () => Response | Promise<Response>): {
	bodies: unknown[];
} {
	const bodies: unknown[] = [];
	server.use(
		http.post(CREATE_URL, async ({ request }) => {
			bodies.push(await request.json());
			return respond();
		}),
	);
	return { bodies };
}

const newKeyButton = () => screen.getByRole('button', { name: 'New key' });

async function openForm(user: UserEvent): Promise<HTMLElement> {
	await waitFor(() =>
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
	);
	await user.click(newKeyButton());
	return screen.findByRole('dialog', { name: 'New API key' });
}

async function fillAndSubmit(
	user: UserEvent,
	dialog: HTMLElement,
	{ name, scopes }: { name: string; scopes: string[] },
): Promise<void> {
	await user.type(within(dialog).getByLabelText('Name'), name);
	for (const scope of scopes) {
		await user.click(within(dialog).getByRole('checkbox', { name: scope }));
	}
	await user.click(within(dialog).getByRole('button', { name: 'Create key' }));
}

async function createKey(user: UserEvent): Promise<HTMLElement> {
	const form = await openForm(user);
	await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });
	return screen.findByRole('dialog', { name: 'Your new API key' });
}

beforeEach(() => {
	answerBilling([keyBilling('FREE', 0)]);
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe('CreateApiKey', () => {
	it('WHEN the key list has not answered yet THEN "New key" keeps its place in the Tab order but a press opens nothing', async () => {
		let release!: () => void;
		const answered = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.get(LIST_URL, async () => {
				await answered;
				return ok([]);
			}),
		);

		const { user } = renderScreen();

		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(newKeyButton()).toBeEnabled();
		await user.tab();
		expect(newKeyButton()).toHaveFocus();
		await user.keyboard('{Enter}');
		await user.click(newKeyButton());
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		release();
		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
	});

	it('WHEN a Free account uses its one key THEN "New key" is disabled, and its hint names the plan and links "upgrade" to billing', async () => {
		answerList([[ACTIVE, REVOKED]]);
		answerBilling([keyBilling('FREE', 1)]);

		renderScreen();

		const upgrade = await screen.findByRole('link', { name: 'upgrade' });
		expect(upgrade).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT);
		expect(upgrade.closest('p')).toHaveAttribute(
			'id',
			newKeyButton().getAttribute('aria-describedby'),
		);
	});

	it('WHEN a Pro account uses 3 of its 5 keys THEN "New key" is enabled, with no hint', async () => {
		answerList([[ACTIVE, apiKey(), apiKey(), REVOKED]]);
		answerBilling([keyBilling('PRO', 3)]);

		renderScreen();

		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(newKeyButton()).not.toHaveAccessibleDescription();
	});

	it('WHEN a Pro account uses all 5 of its keys THEN "New key" is disabled, and its hint says to revoke one, with no upgrade', async () => {
		answerList([[ACTIVE, apiKey(), apiKey(), apiKey(), apiKey()]]);
		answerBilling([keyBilling('PRO', 5)]);

		renderScreen();

		await waitFor(() =>
			expect(newKeyButton()).toHaveAccessibleDescription(PRO_FULL_HINT),
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(screen.queryByRole('link')).not.toBeInTheDocument();
	});

	it('WHEN a Free account uses its one key on a server with billing off THEN the hint says to revoke it, with no upgrade', async () => {
		answerList([[ACTIVE]]);
		answerBilling([keyBilling('FREE', 1, { billingEnabled: false })]);

		renderScreen();

		await waitFor(() =>
			expect(newKeyButton()).toHaveAccessibleDescription(
				'Your Free plan allows 1 API key. Revoke one to make another.',
			),
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(screen.queryByRole('link')).not.toBeInTheDocument();
	});

	it('WHEN the list shows no active key but the plan\'s usage counts one (made in another tab) THEN "New key" is disabled', async () => {
		answerList([[REVOKED]]);
		answerBilling([keyBilling('FREE', 1)]);

		renderScreen();

		await waitFor(() =>
			expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT),
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
	});

	it('WHEN the only key is off on the plan THEN it does not count, and "New key" opens the form', async () => {
		answerList([[OFF, REVOKED]]);
		answerBilling([keyBilling('FREE', 0)]);

		const { user } = renderScreen();

		expect(await openForm(user)).toBeVisible();
	});

	it('WHEN GET /billing has not answered yet THEN "New key" waits, as it waits for the list, and opens once the plan answers', async () => {
		answerList([[]]);
		const answer = deferred();
		const plan = answerBilling([
			async () => {
				await answer.promise;
				return ok(keyBilling('FREE', 0));
			},
		]);

		const { user } = renderScreen();
		await waitFor(() => expect(plan.calls()).toBe(1));
		await settle();

		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		await user.click(newKeyButton());
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

		answer.resolve();
		expect(await openForm(user)).toBeVisible();
	});

	it('WHEN the plan is still loading THEN the hint keeps its width beside "New key", the same once the hint comes', async () => {
		answerList([[ACTIVE]]);
		const answer = deferred();
		answerBilling([
			async () => {
				await answer.promise;
				return ok(keyBilling('FREE', 1));
			},
		]);

		renderScreen();
		const slot = newKeyButton().previousElementSibling;

		expect(slot).toBeEmptyDOMElement();
		expect(slot).toHaveClass('w-64');
		answer.resolve();
		await waitFor(() =>
			expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT),
		);
		expect(newKeyButton().previousElementSibling).toBe(slot);
		expect(slot).toHaveClass('w-64');
	});

	it('WHEN the plan answers with room THEN the held slot goes and "New key" has no hint', async () => {
		answerList([[ACTIVE]]);
		answerBilling([keyBilling('PRO', 1)]);

		renderScreen();

		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(newKeyButton().previousElementSibling).toBeNull();
	});

	it('WHEN GET /billing fails THEN "New key" is enabled even with a key active, and the API\'s 429 says why the create is refused', async () => {
		answerList([[ACTIVE]]);
		answerBilling([
			() =>
				fail(
					HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
					'INTERNAL_ERROR',
					'Internal server error',
				),
		]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_API_KEYS',
				FULL_MESSAGE,
			),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });

		expect(await within(form).findByRole('alert')).toHaveTextContent(
			FULL_MESSAGE,
		);
	});

	it('WHEN every key is revoked THEN "New key" is enabled and opens the form', async () => {
		answerList([[REVOKED]]);

		const { user } = renderScreen();
		const form = await openForm(user);

		expect(within(form).getByLabelText('Name')).toBeInTheDocument();
		expect(
			within(form).getByRole('checkbox', { name: 'Read' }),
		).not.toBeChecked();
		expect(
			within(form).getByRole('checkbox', { name: 'Write' }),
		).not.toBeChecked();
		expect(
			screen.getByRole('button', { name: 'New key', hidden: true }),
		).not.toHaveAccessibleDescription();
	});

	it('WHEN the form is sent empty THEN each field says what is missing and nothing is sent', async () => {
		answerList([[]]);
		const create = answerCreate(() =>
			ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await user.click(within(form).getByRole('button', { name: 'Create key' }));

		expect(await within(form).findByText('Enter a name.')).toBeInTheDocument();
		expect(within(form).getByText('Choose at least one scope.')).toBeVisible();
		expect(within(form).getByLabelText('Name')).toHaveAttribute(
			'aria-invalid',
			'true',
		);
		expect(create.bodies).toStrictEqual([]);
	});

	it('WHEN only the scopes are missing THEN focus lands on the first scope once it is marked invalid', async () => {
		answerList([[]]);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		const form = await openForm(user);
		const read = within(form).getByRole('checkbox', { name: 'Read' });
		const invalidOnFocus: (string | null)[] = [];
		read.addEventListener('focusin', () =>
			invalidOnFocus.push(read.getAttribute('aria-invalid')),
		);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: [] });

		await waitFor(() => expect(read).toHaveFocus());
		expect(invalidOnFocus).toStrictEqual(['true']);
		expect(within(form).getByText('Choose at least one scope.')).toBeVisible();
	});

	it('WHEN a name and scopes are sent THEN POST /api-keys gets the trimmed name and the scopes, and the secret shows once with Copy and the warning', async () => {
		answerList([[REVOKED], [CREATED_AS_LISTED, REVOKED]]);
		const create = answerCreate(() =>
			ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, {
			name: '  Shop sync  ',
			scopes: ['Write', 'Read'],
		});
		const secretDialog = await screen.findByRole('dialog', {
			name: 'Your new API key',
		});

		expect(create.bodies).toStrictEqual([
			{ name: 'Shop sync', scopes: ['read', 'write'] },
		]);
		expect(screen.getAllByText(SECRET)).toHaveLength(1);
		expect(within(secretDialog).getByText(SECRET)).toBeVisible();
		expect(secretDialog).toHaveAccessibleDescription(
			"Copy it now. You won't see this key again.",
		);
		expect(
			within(secretDialog).getByRole('button', { name: 'Copy key' }),
		).toBeEnabled();
	});

	it('WHEN the secret shows THEN the dialog names the new key and its scopes beside it, and says to keep it safe', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		const secretDialog = await createKey(user);

		expect(within(secretDialog).getByText('Shop sync')).toBeVisible();
		expect(
			within(
				within(secretDialog).getByRole('list', { name: 'Scopes' }),
			).getAllByRole('listitem'),
		).toHaveLength(1);
		expect(
			within(secretDialog).getByText(/Keep it somewhere safe/),
		).toHaveTextContent(
			"Keep it somewhere safe, such as your server's secret settings. If you lose it, revoke this key and create a new one.",
		);
	});

	it('WHEN a scope option is pressed beside its box, on its description THEN the box is ticked, and the box keeps the scope alone as its name', async () => {
		answerList([[]]);

		const { user } = renderScreen();
		const form = await openForm(user);
		await user.click(
			within(form).getByText(
				'Read jobs, pipelines and products (the GET requests).',
			),
		);

		const read = within(form).getByRole('checkbox', { name: 'Read' });
		expect(read).toBeChecked();
		expect(read).toHaveAccessibleDescription(
			'Read jobs, pipelines and products (the GET requests).',
		);
	});

	it('WHEN the user clicks outside the secret dialog THEN it stays open with the secret', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		const secretDialog = await createKey(user);
		// Radix closes on a pointerdown outside; user-event refuses the body under its pointer-events: none.
		fireEvent.pointerDown(document.body);

		expect(secretDialog).toBeInTheDocument();
		expect(within(secretDialog).getByText(SECRET)).toBeInTheDocument();
	});

	it('WHEN the user clicks outside the form dialog THEN it closes', async () => {
		answerList([[]]);

		const { user } = renderScreen();
		await openForm(user);
		fireEvent.pointerDown(document.body);

		await waitFor(() =>
			expect(
				screen.queryByRole('dialog', { name: 'New API key' }),
			).not.toBeInTheDocument(),
		);
	});

	it('WHEN Copy is pressed THEN the clipboard holds the secret', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		const secretDialog = await createKey(user);
		await user.click(
			within(secretDialog).getByRole('button', { name: 'Copy key' }),
		);

		await expect(navigator.clipboard.readText()).resolves.toBe(SECRET);
	});

	it.each([
		[
			'Done',
			(user: UserEvent, dialog: HTMLElement) =>
				user.click(within(dialog).getByRole('button', { name: 'Done' })),
		],
		[
			'the close button',
			(user: UserEvent, dialog: HTMLElement) =>
				user.click(within(dialog).getByRole('button', { name: 'Close' })),
		],
		['Escape', (user: UserEvent) => user.keyboard('{Escape}')],
	])(
		'WHEN the secret dialog is closed with %s THEN neither the DOM nor the store holds the secret, nothing logged, toasted or put in the URL, and "New key" is disabled',
		async (_how, close) => {
			const list = answerList([[REVOKED], [CREATED_AS_LISTED, REVOKED]]);
			answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));
			const spies = spyOnOutputs();

			const { user, store } = renderScreen();
			const statesSeen: string[] = [];
			const unsubscribe = store.subscribe(() => {
				statesSeen.push(JSON.stringify(store.getState()));
			});

			const secretDialog = await createKey(user);
			expect(document.body.textContent).toContain(SECRET);
			await close(user, secretDialog);

			await waitFor(() =>
				expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
			);
			await waitFor(() => {
				expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
				expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT);
				expect(
					within(screen.getByRole('list', { name: 'Keys' })).getByText(
						'Shop sync',
					),
				).toBeVisible();
			});
			unsubscribe();

			expect(document.documentElement.outerHTML).not.toContain(SECRET);
			expect(statesSeen.length).toBeGreaterThan(0);
			for (const state of statesSeen) expect(state).not.toContain(SECRET);
			expect(JSON.stringify(store.getState())).not.toContain(SECRET);
			expect(store.getState().api.mutations).toStrictEqual({});
			expect(window.location.href).not.toContain(SECRET);
			for (const spy of spies) {
				for (const call of spy.mock.calls) {
					expect(JSON.stringify(call)).not.toContain(SECRET);
				}
			}
			for (const method of TOAST_METHODS) {
				expect(toast[method]).not.toHaveBeenCalled();
			}

			expect(list.calls()).toBe(2);
		},
	);

	it('WHEN the secret dialog is closed before the list has fetched the new key THEN "New key" is already disabled and stays so', async () => {
		let release!: () => void;
		const refetched = new Promise<void>((resolve) => {
			release = resolve;
		});
		let listCalls = 0;
		server.use(
			http.get(LIST_URL, async () => {
				listCalls += 1;
				if (listCalls === 1) return ok([REVOKED]);
				await refetched;
				return ok([CREATED_AS_LISTED, REVOKED]);
			}),
		);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		const secretDialog = await createKey(user);
		await user.click(
			within(secretDialog).getByRole('button', { name: 'Done' }),
		);
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);

		expect(
			within(screen.getByRole('list', { name: 'Keys' })).queryByText(
				'Shop sync',
			),
		).not.toBeInTheDocument();
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT);

		release();
		await within(screen.getByRole('list', { name: 'Keys' })).findByText(
			'Shop sync',
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
	});

	it('WHEN the refetched list shows the new key already revoked (in another tab) THEN "New key" is enabled again and opens an empty form, never the old secret', async () => {
		answerList([
			[REVOKED],
			[
				{ ...CREATED_AS_LISTED, revokedAt: '2026-12-07T10:00:00.000Z' },
				REVOKED,
			],
		]);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		const secretDialog = await createKey(user);
		await user.click(
			within(secretDialog).getByRole('button', { name: 'Done' }),
		);

		await within(screen.getByRole('list', { name: 'Keys' })).findByText(
			'Shop sync',
		);
		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(newKeyButton()).not.toHaveAccessibleDescription();

		const form = await openForm(user);
		expect(within(form).getByLabelText('Name')).toHaveValue('');
		expect(
			screen.queryByRole('dialog', { name: 'Your new API key' }),
		).not.toBeInTheDocument();
		expect(document.documentElement.outerHTML).not.toContain(SECRET);
	});

	it('WHEN keys are turned off on the server (403 API_KEYS_DISABLED) THEN the form says so, nothing is toasted and the list stays as it was', async () => {
		const list = answerList([[REVOKED]]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.FORBIDDEN,
				'API_KEYS_DISABLED',
				'API keys are turned off on this server',
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });

		expect(await within(form).findByRole('alert')).toHaveTextContent(
			'API keys are turned off on this server.',
		);
		expect(toastError).not.toHaveBeenCalled();
		expect(
			within(
				screen.getByRole('list', { name: 'Keys', hidden: true }),
			).getByText('Old sync'),
		).toBeInTheDocument();
		expect(list.calls()).toBe(1);

		await user.click(within(form).getByRole('button', { name: 'Cancel' }));
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(
			within(screen.getByRole('list', { name: 'Keys' })).getByText('Old sync'),
		).toBeVisible();
		expect(list.calls()).toBe(1);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it("WHEN the plan's keys are in use where this tab didn't see it (429 TOO_MANY_API_KEYS) THEN the form shows the API's message, the list and the plan refetch, and \"New key\" turns disabled", async () => {
		const list = answerList([[], [ACTIVE]]);
		const plan = answerBilling([keyBilling('FREE', 0), keyBilling('FREE', 1)]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_API_KEYS',
				FULL_MESSAGE,
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });

		expect(await within(form).findByRole('alert')).toHaveTextContent(
			FULL_MESSAGE,
		);
		expect(toastError).not.toHaveBeenCalled();
		await waitFor(() => {
			expect(list.calls()).toBe(2);
			expect(plan.calls()).toBe(2);
		});

		await user.click(within(form).getByRole('button', { name: 'Cancel' }));
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		await waitFor(() => {
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
			expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT);
		});
	});

	it('WHEN the plan was lowered elsewhere (429 TOO_MANY_API_KEYS against a Pro limit read before) THEN the refetched plan disables "New key" though the list is unchanged', async () => {
		answerList([[ACTIVE]]);
		answerBilling([keyBilling('PRO', 1), keyBilling('FREE', 1)]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_API_KEYS',
				FULL_MESSAGE,
			),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });
		await within(form).findByRole('alert');
		await user.click(within(form).getByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT),
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
	});

	it('WHEN the hourly limit answers 429 with Retry-After THEN the wait shows in minutes, the form cannot be sent again, nothing is retried, and "New key" stays disabled after closing', async () => {
		answerList([[]]);
		const create = answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too Many Requests',
				{ headers: { 'Retry-After': '3600' } },
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });

		expect(await within(form).findByRole('alert')).toHaveTextContent(
			'Too many requests — try again in 60 min.',
		);
		const button = within(form).getByRole('button', { name: 'Create key' });
		expect(button).toHaveAttribute('aria-disabled', 'true');
		await user.click(button);
		await user.keyboard('{Enter}');
		fireEvent.submit(button);
		expect(toastError).not.toHaveBeenCalled();

		await user.click(within(form).getByRole('button', { name: 'Cancel' }));
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(
			screen.getByText('Too many requests — try again in 60 min.'),
		).toBeVisible();
		expect(create.bodies).toHaveLength(1);
	});

	it('WHEN the API refuses the fields (400 VALIDATION_FAILED) THEN each message goes under its field and one without a field shows above the buttons', async () => {
		answerList([[]]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.BAD_REQUEST,
				'VALIDATION_FAILED',
				'Validation failed',
				{
					details: [
						'name: must not contain a NUL character',
						'scopes.0: Invalid option: expected one of "read"|"write"',
						'Unrecognized key: "extra"',
					],
				},
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });

		expect(
			await within(form).findByText('must not contain a NUL character'),
		).toBeVisible();
		expect(
			within(form).getByText('Invalid option: expected one of "read"|"write"'),
		).toBeVisible();
		expect(within(form).getByRole('alert')).toHaveTextContent(
			'Unrecognized key: "extra"',
		);
		expect(within(form).getByLabelText('Name')).toHaveAttribute(
			'aria-invalid',
			'true',
		);
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the API refuses the fields without details (400 VALIDATION_FAILED) THEN "Some fields aren\'t valid." shows above the buttons', async () => {
		answerList([[]]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.BAD_REQUEST,
				'VALIDATION_FAILED',
				'Validation failed',
			),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });

		expect(await within(form).findByRole('alert')).toHaveTextContent(
			"Some fields aren't valid.",
		);
	});

	it('WHEN a 429 wait ends THEN the button takes presses again and "You can try again now." is read out from a region there from the start', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		answerList([[]]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too Many Requests',
				{ headers: { 'Retry-After': '2' } },
			),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		const status = within(form).getByRole('status');
		expect(status).toBeEmptyDOMElement();
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });
		await within(form).findByRole('alert');
		expect(status).toBeEmptyDOMElement();
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(2000));
		expect(status).toHaveTextContent('You can try again now.');
		expect(
			within(form).getByRole('button', { name: 'Create key' }),
		).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN a create pressed from the keyboard is under way and then fails THEN the button is never disabled, so focus stays on it', async () => {
		answerList([[]]);
		answerCreate(async () => {
			await delay(30);
			return fail(
				HTTP_STATUS_CODES.FORBIDDEN,
				'API_KEYS_DISABLED',
				'API keys are turned off on this server',
			);
		});

		const { user } = renderScreen();
		const form = await openForm(user);
		await user.type(within(form).getByLabelText('Name'), 'Shop sync');
		await user.click(within(form).getByRole('checkbox', { name: 'Read' }));
		within(form).getByRole('button', { name: 'Cancel' }).focus();
		await user.tab();
		const button = within(form).getByRole('button', { name: 'Create key' });
		expect(button).toHaveFocus();
		await user.keyboard('{Enter}');

		const pending = await within(form).findByRole('button', {
			name: 'Creating…',
		});
		expect(pending).toBeEnabled();
		expect(pending).toHaveFocus();
		await within(form).findByRole('alert');
		expect(button).toBeEnabled();
		expect(button).toHaveFocus();
	});

	it('WHEN the create is in flight THEN the button refuses presses: a second click or Enter sends nothing', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		let release!: () => void;
		const answered = new Promise<void>((resolve) => {
			release = resolve;
		});
		const create = answerCreate(async () => {
			await answered;
			return ok(CREATED, { status: HTTP_STATUS_CODES.CREATED });
		});

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });

		const sending = await within(form).findByRole('button', {
			name: 'Creating…',
		});
		expect(sending).toHaveAttribute('aria-disabled', 'true');
		await user.click(sending);
		await user.keyboard('{Enter}');
		fireEvent.submit(sending);

		release();
		await screen.findByRole('dialog', { name: 'Your new API key' });
		expect(create.bodies).toHaveLength(1);
	});

	it('WHEN the create fails unexpectedly (500) THEN the toast carries the reference and the form stays open', async () => {
		answerList([[]]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
				'INTERNAL_ERROR',
				'Internal server error',
				{ requestId: 'req-123' },
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });

		await waitFor(() =>
			expect(toastError).toHaveBeenCalledExactlyOnceWith(
				'Something went wrong. Reference: req-123',
			),
		);
		expect(screen.getByRole('dialog', { name: 'New API key' })).toBeVisible();
		expect(within(form).queryByRole('alert')).not.toBeInTheDocument();
	});

	it.each([
		[
			'Cancel',
			(user: UserEvent, form: HTMLElement) =>
				user.click(within(form).getByRole('button', { name: 'Cancel' })),
		],
		[
			'the close button',
			(user: UserEvent, form: HTMLElement) =>
				user.click(within(form).getByRole('button', { name: 'Close' })),
		],
		['Escape', (user: UserEvent) => user.keyboard('{Escape}')],
		[
			'a click outside',
			async () => {
				fireEvent.pointerDown(document.body);
			},
		],
	])(
		'WHEN %s comes while the create runs THEN the form stays open and the secret shows once the 201 lands, from one request',
		async (_how, close) => {
			answerList([[], [CREATED_AS_LISTED]]);
			const answer = deferred();
			const create = answerCreate(async () => {
				await answer.promise;
				return ok(CREATED, { status: HTTP_STATUS_CODES.CREATED });
			});

			const { user } = renderScreen();
			const form = await openForm(user);
			await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });
			await within(form).findByRole('button', { name: 'Creating…' });
			expect(
				within(form).getByRole('button', { name: 'Cancel' }),
			).toHaveAttribute('aria-disabled', 'true');

			await close(user, form);
			await act(async () => {});
			expect(screen.getByRole('dialog', { name: 'New API key' })).toBe(form);

			answer.resolve();
			const secretDialog = await screen.findByRole('dialog', {
				name: 'Your new API key',
			});
			expect(within(secretDialog).getByText(SECRET)).toBeVisible();
			expect(create.bodies).toHaveLength(1);
		},
	);

	it.each([
		[
			'Done',
			(user: UserEvent, dialog: HTMLElement) =>
				user.click(within(dialog).getByRole('button', { name: 'Done' })),
		],
		['Escape', (user: UserEvent) => user.keyboard('{Escape}')],
	])(
		'WHEN the secret dialog is closed with %s THEN focus goes back to "New key", which now refuses presses and is described by why',
		async (_how, close) => {
			answerList([[REVOKED], [CREATED_AS_LISTED, REVOKED]]);
			answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

			const { user } = renderScreen();
			const secretDialog = await createKey(user);
			await close(user, secretDialog);
			await waitFor(() =>
				expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
			);

			expect(newKeyButton()).toHaveFocus();
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
			expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT);
			await user.keyboard('{Enter}');
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		},
	);

	it('WHEN the form is cancelled after a 429 TOO_MANY_API_KEYS THEN focus goes back to "New key", described by why it refuses presses', async () => {
		answerList([[], [ACTIVE]]);
		answerBilling([keyBilling('FREE', 0), keyBilling('FREE', 1)]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_API_KEYS',
				FULL_MESSAGE,
			),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });
		await within(form).findByRole('alert');
		// The open dialog hides the page from the accessibility tree.
		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'New key', hidden: true }),
			).toHaveAttribute('aria-disabled', 'true'),
		);
		await user.click(within(form).getByRole('button', { name: 'Cancel' }));
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);

		expect(newKeyButton()).toHaveFocus();
		expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT);
	});

	it('WHEN only the scopes are missing THEN the first scope gets focus and every scope is described by "Choose at least one scope."', async () => {
		answerList([[]]);
		const create = answerCreate(() =>
			ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: [] });

		const read = within(form).getByRole('checkbox', { name: 'Read' });
		await waitFor(() => expect(read).toHaveFocus());
		for (const scope of [
			read,
			within(form).getByRole('checkbox', { name: 'Write' }),
		]) {
			expect(scope).toHaveAccessibleDescription(
				expect.stringContaining('Choose at least one scope.'),
			);
		}
		expect(create.bodies).toStrictEqual([]);
	});

	it('WHEN Enter is pressed in the empty Name field THEN Name is focused again once it is marked invalid and described by "Enter a name."', async () => {
		answerList([[]]);

		const { user } = renderScreen();
		const form = await openForm(user);
		const name = within(form).getByRole('textbox', { name: 'Name' });
		await user.click(name);
		const describedOnFocus: string[] = [];
		name.addEventListener('focus', () => {
			describedOnFocus.push(
				`${name.getAttribute('aria-invalid')}: ${name.getAttribute('aria-describedby')}`,
			);
		});
		await user.keyboard('{Enter}');

		await waitFor(() =>
			expect(describedOnFocus).toStrictEqual([
				'true: create-api-key-name-hint create-api-key-name-error',
			]),
		);
		expect(name).toHaveFocus();
		expect(name).toHaveAccessibleDescription(
			expect.stringContaining('Enter a name.'),
		);
	});

	it('WHEN the form opens THEN Name and Scopes say they are required before any submit', async () => {
		answerList([[]]);

		const { user } = renderScreen();
		const form = await openForm(user);

		expect(form).toHaveAccessibleDescription(
			'A key lets your own scripts call Relay. Your plan sets how many can be active at once.',
		);
		expect(within(form).getByRole('textbox', { name: 'Name' })).toBeRequired();
		expect(within(form).getByText('(required)')).toBeVisible();
		expect(
			within(form).getByRole('group', {
				name: 'Scopes (choose at least one)',
			}),
		).toBeVisible();
	});

	it("WHEN the hourly limit's wait counts down in the form THEN it is announced once as the alert appears, and its ticks change only a part that is not live", async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		answerList([[]]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too Many Requests',
				{ headers: { 'Retry-After': '150' } },
			),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });
		const alert = await within(form).findByRole('alert');
		const countdown = within(alert).getByText(/^Too many requests/);
		expect(countdown).toHaveTextContent(
			'Too many requests — try again in 3 min.',
		);
		expect(countdown).toHaveAttribute('aria-live', 'off');
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(40_000));

		expect(within(form).getByRole('alert')).toBe(alert);
		expect(countdown).toHaveTextContent(
			'Too many requests — try again in 110 s.',
		);
		expect(within(form).getByRole('status')).toBeEmptyDOMElement();
	});

	it('WHEN the secret shows THEN it is marked for page translators to leave alone, so none sends it to its server', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		const secretDialog = await createKey(user);

		const secret = within(secretDialog).getByText(SECRET);
		expect(secret).toHaveAttribute('translate', 'no');
		expect(secret).toHaveClass('notranslate');
	});

	it('WHEN the page is hidden while the secret shows THEN the dialog unmounts before the hide event ends, so a back/forward cache never stores the secret', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		await createKey(user);

		act(() => {
			window.dispatchEvent(
				new PageTransitionEvent('pagehide', { persisted: true }),
			);
			expect(document.documentElement.outerHTML).not.toContain(SECRET);
		});
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('WHEN a page stored with the secret dialog comes back from the back/forward cache THEN the dialog is gone', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		answerCreate(() => ok(CREATED, { status: HTTP_STATUS_CODES.CREATED }));

		const { user } = renderScreen();
		await createKey(user);
		act(() => {
			window.dispatchEvent(
				new PageTransitionEvent('pageshow', { persisted: false }),
			);
		});
		expect(
			screen.getByRole('dialog', { name: 'Your new API key' }),
		).toBeInTheDocument();

		act(() => {
			window.dispatchEvent(
				new PageTransitionEvent('pageshow', { persisted: true }),
			);
		});

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(document.documentElement.outerHTML).not.toContain(SECRET);
	});

	it('WHEN the page is hidden while the form is open THEN the form stays, with what was typed', async () => {
		answerList([[]]);

		const { user } = renderScreen();
		const form = await openForm(user);
		await user.type(within(form).getByLabelText('Name'), 'Shop sync');
		act(() => {
			window.dispatchEvent(
				new PageTransitionEvent('pagehide', { persisted: true }),
			);
		});

		expect(screen.getByRole('dialog', { name: 'New API key' })).toBe(form);
		expect(within(form).getByLabelText('Name')).toHaveValue('Shop sync');
	});

	it('WHEN a create fails with a 500 after making the key THEN the list shows the key and "New key" says the plan is full', async () => {
		answerList([[], [CREATED_AS_LISTED]]);
		answerCreate(() =>
			fail(
				HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
				'INTERNAL_ERROR',
				'Internal server error',
			),
		);

		const { user } = renderScreen();
		const form = await openForm(user);
		await fillAndSubmit(user, form, { name: 'Shop sync', scopes: ['Read'] });
		await within(
			screen.getByRole('list', { name: 'Keys', hidden: true }),
		).findByText('Shop sync');
		await user.click(within(form).getByRole('button', { name: 'Cancel' }));
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);

		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT);
	});
});
