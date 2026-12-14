import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import {
	API_ROUTES,
	HTTP_STATUS_CODES,
	NETWORK_ERROR_MESSAGE,
} from '@/shared/config';
import { toast } from '@/shared/ui';

import { deferred, settle } from '@/__tests__/async';
import { adminViewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import type { RevokeTarget } from '../model';
import { AdminRevokeApiKeys } from './admin-revoke-api-keys';

const REVOKE_URL = `${apiUrl}${API_ROUTES.ADMIN.API_KEYS.REVOKE}`;

const NOW = new Date('2026-12-08T10:00:00.000Z').getTime();

const BOB: RevokeTarget = { kind: 'account', email: 'bob@example.com' };
const ALICE: RevokeTarget = { kind: 'account', email: 'alice@example.com' };
const EVERYONE: RevokeTarget = { kind: 'every-account' };

const PHRASE = 'revoke every key';

type RevokeBody = { email?: string; dryRun: boolean };
type Answer = Response | Promise<Response>;

function answerRevoke(
	respond: (body: RevokeBody, index: number) => Answer = (body) =>
		ok(body.dryRun ? { matched: 3, revoked: 0 } : { matched: 3, revoked: 3 }),
) {
	const bodies: RevokeBody[] = [];
	server.use(
		http.post(REVOKE_URL, async ({ request }) => {
			const body = (await request.json()) as RevokeBody;
			bodies.push(body);
			return respond(body, bodies.length - 1);
		}),
	);
	return {
		bodies: () => bodies,
		dryRuns: () => bodies.filter((body) => body.dryRun),
		revokes: () => bodies.filter((body) => !body.dryRun),
	};
}

function renderRevoke(target: RevokeTarget) {
	const user = userEvent.setup();
	const view = renderWithProviders(<AdminRevokeApiKeys target={target} />, {
		preloadedState: signedInState(adminViewer()),
	});
	return {
		user,
		...view,
		retarget: (next: RevokeTarget) =>
			view.rerender(<AdminRevokeApiKeys target={next} />),
	};
}

const trigger = (name: string | RegExp) => screen.getByRole('button', { name });

async function openConfirm(
	user: UserEvent,
	name: string | RegExp = /^Revoke /,
): Promise<HTMLElement> {
	await user.click(trigger(name));
	return screen.findByRole('dialog');
}

const confirmButton = (dialog: HTMLElement) =>
	within(dialog).getByRole('button', { name: /^Revoke \d/ });

const answerRevoke429 = (retryAfterSeconds: number) =>
	answerRevoke((body) =>
		body.dryRun
			? ok({ matched: 3, revoked: 0 })
			: fail(
					HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
					'TOO_MANY_REQUESTS',
					'Too many requests; retry after the seconds in Retry-After',
					{ headers: { 'Retry-After': String(retryAfterSeconds) } },
				),
	);

const OUTCOME_UNKNOWN =
	"It isn't known whether these keys were revoked: Relay's answer didn't come through. The list reloads to show where they stand, and the next press counts again before revoking.";

const LOST_ANSWERS: [string, () => Response][] = [
	['no answer at all', () => HttpResponse.error()],
	[
		'a proxy 502 with an HTML body',
		() =>
			new HttpResponse('<html><body>Bad gateway</body></html>', {
				status: 502,
				headers: { 'Content-Type': 'text/html' },
			}),
	],
	[
		'500 INTERNAL_ERROR',
		() =>
			fail(
				HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
				'INTERNAL_ERROR',
				'Internal server error',
			),
	],
];

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('AdminRevokeApiKeys: one account', () => {
	it('WHEN the button is clicked THEN a dry run for that email asks first, and the dialog asks "Revoke 3 keys?" with nothing revoked yet', async () => {
		const revoke = answerRevoke();
		const { user } = renderRevoke(BOB);

		const dialog = await openConfirm(
			user,
			'Revoke the keys of bob@example.com…',
		);

		expect(dialog).toHaveAccessibleName('Revoke 3 keys?');
		expect(dialog).toHaveTextContent(
			"Every active key of bob@example.com stops working on its next request. You can't undo this.",
		);
		expect(revoke.bodies()).toStrictEqual([
			{ email: 'bob@example.com', dryRun: true },
		]);
		expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
	});

	it('WHEN confirmed THEN the revoke sends the same email as the dry run, the dialog closes and the outcome is told', async () => {
		const revoke = answerRevoke();
		const { user } = renderRevoke(BOB);

		const dialog = await openConfirm(user);
		await user.click(confirmButton(dialog));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Revoked 3 keys of bob@example.com.',
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(revoke.bodies()).toStrictEqual([
			{ email: 'bob@example.com', dryRun: true },
			{ email: 'bob@example.com', dryRun: false },
		]);
	});

	it('WHEN exactly one key matches THEN the dialog asks "Revoke 1 key?" and offers "Revoke 1 key"', async () => {
		answerRevoke(() => ok({ matched: 1, revoked: 0 }));
		const { user } = renderRevoke(BOB);

		const dialog = await openConfirm(user);

		expect(dialog).toHaveAccessibleName('Revoke 1 key?');
		expect(confirmButton(dialog)).toHaveAccessibleName('Revoke 1 key');
	});

	it('WHEN the dry run finds no active key THEN no dialog opens, nothing else is sent, and it says so', async () => {
		const revoke = answerRevoke(() => ok({ matched: 0, revoked: 0 }));
		const { user } = renderRevoke(BOB);

		await user.click(trigger('Revoke the keys of bob@example.com…'));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'bob@example.com has no active keys.',
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(revoke.bodies()).toHaveLength(1);
	});

	it('WHEN the real revoke answers another number than the dry run THEN the outcome tells both', async () => {
		answerRevoke((body) =>
			ok(body.dryRun ? { matched: 3, revoked: 0 } : { matched: 4, revoked: 4 }),
		);
		const { user } = renderRevoke(BOB);

		const dialog = await openConfirm(user);
		await user.click(confirmButton(dialog));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Revoked 4 keys of bob@example.com. The check counted 3: keys changed in between.',
		);
	});

	it('WHEN Cancel or Escape is used THEN the dialog closes and nothing is revoked', async () => {
		const revoke = answerRevoke();
		const { user } = renderRevoke(BOB);

		const first = await openConfirm(user);
		await user.click(within(first).getByRole('button', { name: 'Cancel' }));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

		await openConfirm(user);
		await user.keyboard('{Escape}');
		await settle();

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(revoke.revokes()).toHaveLength(0);
		expect(revoke.dryRuns()).toHaveLength(2);
	});
});

describe('AdminRevokeApiKeys: every account', () => {
	it('WHEN no email is set THEN the dry run has no email, the confirm asks for the typed phrase, and its button takes a press', async () => {
		const revoke = answerRevoke(() => ok({ matched: 57, revoked: 0 }));
		const { user } = renderRevoke(EVERYONE);

		const dialog = await openConfirm(user, "Revoke every account's keys…");

		expect(dialog).toHaveAccessibleName('Revoke 57 keys?');
		expect(dialog).toHaveTextContent(
			"Every active key of every account, yours included, stops working on its next request: every script that uses one fails until its owner makes a new key. You can't undo this.",
		);
		expect(revoke.bodies()).toStrictEqual([{ dryRun: true }]);
		expect(
			within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`),
		).toHaveValue('');
		expect(confirmButton(dialog)).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN a wrong phrase is typed and submitted with Enter THEN nothing is revoked and the field says what to type', async () => {
		const revoke = answerRevoke(() => ok({ matched: 57, revoked: 0 }));
		const { user } = renderRevoke(EVERYONE);
		const dialog = await openConfirm(user);
		const phrase = within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`);

		await user.type(phrase, 'Revoke every key{Enter}');
		await settle();

		expect(phrase).toHaveAttribute('aria-invalid', 'true');
		expect(phrase).toHaveAccessibleDescription(
			`Type “${PHRASE}” exactly as shown.`,
		);
		expect(phrase).toHaveFocus();
		expect(revoke.revokes()).toHaveLength(0);
		expect(revoke.bodies()).toHaveLength(1);
		expect(screen.getByRole('dialog')).toBeInTheDocument();
	});

	it('WHEN the confirm is pressed before the phrase matches THEN the field says what to type, and the message goes once it matches', async () => {
		const revoke = answerRevoke(() => ok({ matched: 57, revoked: 0 }));
		const { user } = renderRevoke(EVERYONE);
		const dialog = await openConfirm(user);
		const phrase = within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`);
		await user.type(phrase, 'revoke all keys');

		await user.click(confirmButton(dialog));
		await settle();

		expect(phrase).toHaveAccessibleDescription(
			`Type “${PHRASE}” exactly as shown.`,
		);
		expect(revoke.revokes()).toHaveLength(0);

		await user.clear(phrase);
		await user.type(phrase, PHRASE);

		expect(phrase).toHaveAttribute('aria-invalid', 'false');
		expect(phrase).not.toHaveAccessibleDescription();
	});

	it('WHEN the form is submitted with a wrong phrase anyway THEN the field says so and nothing is sent', async () => {
		const revoke = answerRevoke(() => ok({ matched: 57, revoked: 0 }));
		const { user } = renderRevoke(EVERYONE);
		const dialog = await openConfirm(user);
		const phrase = within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`);
		await user.type(phrase, 'revoke every');

		await act(async () => {
			phrase.closest('form')?.requestSubmit();
		});
		await settle();

		expect(
			await within(dialog).findByText(`Type “${PHRASE}” exactly as shown.`),
		).toBeInTheDocument();
		expect(phrase).toHaveAttribute('aria-invalid', 'true');
		expect(revoke.revokes()).toHaveLength(0);
	});

	it('WHEN the phrase is typed exactly THEN the revoke goes out once, with no email, and the outcome is told', async () => {
		const revoke = answerRevoke((body) =>
			ok(
				body.dryRun
					? { matched: 57, revoked: 0 }
					: { matched: 57, revoked: 57 },
			),
		);
		const { user } = renderRevoke(EVERYONE);
		const dialog = await openConfirm(user);

		await user.type(
			within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`),
			PHRASE,
		);
		expect(confirmButton(dialog)).toBeEnabled();
		await user.click(confirmButton(dialog));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'Revoked 57 keys across every account.',
		);
		expect(revoke.revokes()).toStrictEqual([{ dryRun: false }]);
	});

	it('WHEN the dialog is opened again THEN the phrase typed before is gone', async () => {
		answerRevoke(() => ok({ matched: 57, revoked: 0 }));
		const { user } = renderRevoke(EVERYONE);

		const first = await openConfirm(user);
		await user.type(
			within(first).getByLabelText(`Type “${PHRASE}” to confirm`),
			PHRASE,
		);
		await user.click(within(first).getByRole('button', { name: 'Cancel' }));
		const second = await openConfirm(user);

		expect(
			within(second).getByLabelText(`Type “${PHRASE}” to confirm`),
		).toHaveValue('');
	});
});

describe('AdminRevokeApiKeys: one request per action', () => {
	it('WHEN the button is clicked twice before it re-renders THEN one dry run is sent', async () => {
		const held = deferred();
		const revoke = answerRevoke(async () => {
			await held.promise;
			return ok({ matched: 3, revoked: 0 });
		});
		renderRevoke(BOB);
		const button = trigger('Revoke the keys of bob@example.com…');

		await act(async () => {
			button.click();
			button.click();
		});

		const checking = screen.getByRole('button', { name: 'Checking…' });
		expect(checking).toHaveAttribute('aria-disabled', 'true');
		expect(checking).toHaveAttribute('aria-busy', 'true');
		held.resolve();
		await screen.findByRole('dialog');
		expect(revoke.bodies()).toHaveLength(1);
	});

	it('WHEN the button reads Checking… THEN it keeps focus and ignores presses, and closing the dialog gives focus back to it', async () => {
		const held = deferred();
		const revoke = answerRevoke(async () => {
			await held.promise;
			return ok({ matched: 3, revoked: 0 });
		});
		const { user } = renderRevoke(BOB);

		await user.click(trigger('Revoke the keys of bob@example.com…'));
		const checking = screen.getByRole('button', { name: 'Checking…' });
		// A disabled control loses focus in a browser, though jsdom keeps it there.
		expect(checking).toBeEnabled();
		expect(checking).toHaveFocus();
		await user.click(checking);
		held.resolve();
		const dialog = await screen.findByRole('dialog');
		await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(trigger('Revoke the keys of bob@example.com…')).toHaveFocus(),
		);
		expect(revoke.bodies()).toHaveLength(1);
	});

	it('WHEN the button is double-clicked THEN one dry run is sent and one dialog opens', async () => {
		const revoke = answerRevoke();
		const { user } = renderRevoke(BOB);

		await user.dblClick(trigger('Revoke the keys of bob@example.com…'));
		await settle();

		expect(screen.getAllByRole('dialog')).toHaveLength(1);
		expect(revoke.bodies()).toHaveLength(1);
	});

	it('WHEN the confirm is pressed twice before it re-renders THEN one revoke is sent, and it reads Revoking… and refuses a further press or Enter meanwhile', async () => {
		const held = deferred();
		const revoke = answerRevoke(async (body) => {
			if (!body.dryRun) await held.promise;
			return ok(
				body.dryRun ? { matched: 3, revoked: 0 } : { matched: 3, revoked: 3 },
			);
		});
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);
		const button = confirmButton(dialog);

		await act(async () => {
			button.click();
			button.click();
		});

		const revoking = await within(dialog).findByRole('button', {
			name: 'Revoking…',
		});
		expect(revoking).toHaveAttribute('aria-disabled', 'true');
		await user.click(revoking);
		await user.keyboard('{Enter}');
		held.resolve();
		await screen.findByText('Revoked 3 keys of bob@example.com.');
		expect(revoke.revokes()).toHaveLength(1);
	});

	it('WHEN a revoke pressed from the keyboard is under way and then fails THEN the confirm is never disabled, so focus stays on it', async () => {
		const held = deferred();
		answerRevoke(async (body) => {
			if (body.dryRun) return ok({ matched: 3, revoked: 0 });
			await held.promise;
			return fail(HTTP_STATUS_CODES.FORBIDDEN, 'FORBIDDEN', 'Forbidden');
		});
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		within(dialog).getByRole('button', { name: 'Cancel' }).focus();
		await user.tab();
		const button = confirmButton(dialog);
		expect(button).toHaveFocus();
		await user.keyboard('{Enter}');

		const revoking = await within(dialog).findByRole('button', {
			name: 'Revoking…',
		});
		expect(revoking).toBeEnabled();
		expect(revoking).toHaveFocus();
		held.resolve();
		await within(dialog).findByRole('alert');
		expect(button).toBeEnabled();
		expect(button).toHaveFocus();
	});

	it('WHEN the revoke is running THEN Escape and Cancel leave the dialog open, and Cancel keeps focus', async () => {
		const held = deferred();
		answerRevoke(async (body) => {
			if (!body.dryRun) await held.promise;
			return ok(
				body.dryRun ? { matched: 3, revoked: 0 } : { matched: 3, revoked: 3 },
			);
		});
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		await user.click(confirmButton(dialog));
		await user.keyboard('{Escape}');
		const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
		await user.click(cancel);
		await user.keyboard('{Enter}');

		expect(screen.getByRole('dialog')).toBeInTheDocument();
		expect(cancel).toHaveAttribute('aria-disabled', 'true');
		expect(cancel).toBeEnabled();
		expect(cancel).toHaveFocus();
		held.resolve();
		await screen.findByText('Revoked 3 keys of bob@example.com.');
	});
});

describe('AdminRevokeApiKeys: the count belongs to its filter', () => {
	it('WHEN the email filter changes while the dialog is open THEN the dialog closes, nothing is revoked, and the next check is for the new email', async () => {
		const revoke = answerRevoke();
		const { user, retarget } = renderRevoke(BOB);
		await openConfirm(user);

		retarget(ALICE);

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(revoke.revokes()).toHaveLength(0);

		const dialog = await openConfirm(
			user,
			'Revoke the keys of alice@example.com…',
		);
		await user.click(confirmButton(dialog));
		await screen.findByText('Revoked 3 keys of alice@example.com.');

		expect(revoke.bodies()).toStrictEqual([
			{ email: 'bob@example.com', dryRun: true },
			{ email: 'alice@example.com', dryRun: true },
			{ email: 'alice@example.com', dryRun: false },
		]);
	});

	it('WHEN the email filter is cleared while one account is being confirmed THEN it never becomes a revoke of every account', async () => {
		const revoke = answerRevoke();
		const { user, retarget } = renderRevoke(BOB);
		await openConfirm(user);

		retarget(EVERYONE);
		await settle();

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(trigger("Revoke every account's keys…")).toBeEnabled();
		expect(revoke.revokes()).toHaveLength(0);
	});

	it('WHEN the filter changes while the dry run is on its way THEN its answer opens no dialog', async () => {
		const held = deferred();
		const revoke = answerRevoke(async () => {
			await held.promise;
			return ok({ matched: 3, revoked: 0 });
		});
		const { user, retarget } = renderRevoke(BOB);

		await user.click(trigger('Revoke the keys of bob@example.com…'));
		retarget(ALICE);
		await act(async () => {
			held.resolve();
			await settle();
		});

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(trigger('Revoke the keys of alice@example.com…')).toBeEnabled();
		expect(revoke.bodies()).toStrictEqual([
			{ email: 'bob@example.com', dryRun: true },
		]);
	});

	it('WHEN the count is over a minute old at the confirm THEN it is checked again for the same email first, and only the next press revokes', async () => {
		const counts = [3, 5];
		const revoke = answerRevoke((body) =>
			ok(
				body.dryRun
					? { matched: counts.shift() ?? 0, revoked: 0 }
					: { matched: 5, revoked: 5 },
			),
		);
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		vi.setSystemTime(new Date(NOW + 61_000));
		await user.click(confirmButton(dialog));

		await waitFor(() =>
			expect(screen.getByRole('dialog')).toHaveAccessibleName('Revoke 5 keys?'),
		);
		expect(
			within(screen.getByRole('dialog')).getByRole('alert'),
		).toHaveTextContent(
			'Keys may have changed since the first count, so it was checked again. Check the number, then revoke.',
		);
		expect(revoke.revokes()).toHaveLength(0);

		await user.click(confirmButton(screen.getByRole('dialog')));
		await screen.findByText('Revoked 5 keys of bob@example.com.');

		expect(revoke.bodies()).toStrictEqual([
			{ email: 'bob@example.com', dryRun: true },
			{ email: 'bob@example.com', dryRun: true },
			{ email: 'bob@example.com', dryRun: false },
		]);
	});

	it('WHEN the stale count is checked again and none are left THEN the dialog closes with nothing revoked', async () => {
		const counts = [3, 0];
		const revoke = answerRevoke(() =>
			ok({ matched: counts.shift() ?? 0, revoked: 0 }),
		);
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		vi.setSystemTime(new Date(NOW + 61_000));
		await user.click(confirmButton(dialog));

		expect(await screen.findByRole('status')).toHaveTextContent(
			'bob@example.com has no active keys.',
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(revoke.revokes()).toHaveLength(0);
	});

	it('WHEN a fresh count is confirmed THEN no second dry run is sent', async () => {
		const revoke = answerRevoke();
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		vi.setSystemTime(new Date(NOW + 59_000));
		await user.click(confirmButton(dialog));
		await screen.findByText('Revoked 3 keys of bob@example.com.');

		expect(revoke.dryRuns()).toHaveLength(1);
	});

	it('WHEN the real revoke fails with no telling what it did THEN the next press counts again before revoking', async () => {
		const revoke = answerRevoke((body, index) => {
			if (body.dryRun) return ok({ matched: 3, revoked: 0 });
			return index === 1
				? fail(
						HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
						'INTERNAL_ERROR',
						'Internal server error',
					)
				: ok({ matched: 1, revoked: 1 });
		});
		const toastError = vi.spyOn(toast, 'error');
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		await user.click(confirmButton(dialog));
		await waitFor(() => expect(toastError).toHaveBeenCalledOnce());
		expect(screen.getByRole('dialog')).toBeInTheDocument();

		await user.click(confirmButton(screen.getByRole('dialog')));
		await waitFor(() => expect(revoke.bodies()).toHaveLength(3));

		expect(revoke.bodies().map((body) => body.dryRun)).toStrictEqual([
			true,
			false,
			true,
		]);
		expect(screen.getByRole('dialog')).toBeInTheDocument();
	});

	it.each(LOST_ANSWERS)(
		'WHEN the answer to the real revoke is lost (%s) THEN the dialog says the outcome is unknown, and the next press counts again',
		async (_, lost) => {
			const revoke = answerRevoke((body, index) => {
				if (body.dryRun)
					return ok({ matched: index === 0 ? 3 : 1, revoked: 0 });
				return lost();
			});
			const { user } = renderRevoke(BOB);
			const dialog = await openConfirm(user);

			await user.click(confirmButton(dialog));

			expect(await within(dialog).findByRole('alert')).toHaveTextContent(
				OUTCOME_UNKNOWN,
			);
			expect(screen.queryByText(/^Revoked /)).not.toBeInTheDocument();

			await user.click(confirmButton(screen.getByRole('dialog')));

			await waitFor(() =>
				expect(screen.getByRole('dialog')).toHaveAccessibleName(
					'Revoke 1 key?',
				),
			);
			expect(screen.getByRole('dialog')).not.toHaveTextContent(OUTCOME_UNKNOWN);
			expect(revoke.bodies()).toStrictEqual([
				{ email: 'bob@example.com', dryRun: true },
				{ email: 'bob@example.com', dryRun: false },
				{ email: 'bob@example.com', dryRun: true },
			]);
		},
	);

	it('WHEN the answer to a stale recount is lost THEN the outcome-unknown copy does not show: nothing was revoked', async () => {
		const revoke = answerRevoke((body, index) =>
			index === 0 ? ok({ matched: 3, revoked: 0 }) : HttpResponse.error(),
		);
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		vi.setSystemTime(new Date(NOW + 61_000));
		await user.click(confirmButton(dialog));
		await waitFor(() => expect(revoke.bodies()).toHaveLength(2));
		await settle();

		expect(revoke.revokes()).toHaveLength(0);
		expect(screen.getByRole('dialog')).not.toHaveTextContent(OUTCOME_UNKNOWN);
	});
});

describe('AdminRevokeApiKeys: refusals', () => {
	it('WHEN the dry run is refused with 403 THEN the access copy shows and no dialog opens', async () => {
		answerRevoke(() =>
			fail(HTTP_STATUS_CODES.FORBIDDEN, 'FORBIDDEN', 'Forbidden'),
		);
		const toastError = vi.spyOn(toast, 'error');
		const { user } = renderRevoke(EVERYONE);

		await user.click(trigger("Revoke every account's keys…"));

		expect(await screen.findByRole('alert')).toHaveTextContent(
			"You don't have access to this page.",
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the revoke is refused with 403 THEN the dialog stays open with the access copy', async () => {
		const revoke = answerRevoke((body) =>
			body.dryRun
				? ok({ matched: 3, revoked: 0 })
				: fail(HTTP_STATUS_CODES.FORBIDDEN, 'FORBIDDEN', 'Forbidden'),
		);
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		await user.click(confirmButton(dialog));

		expect(await within(dialog).findByRole('alert')).toHaveTextContent(
			"You don't have access to this page.",
		);
		expect(dialog).not.toHaveTextContent(OUTCOME_UNKNOWN);
		expect(revoke.revokes()).toHaveLength(1);
	});

	it('WHEN the dry run hits the rate limit (429 with Retry-After) THEN the wait shows, the button is disabled, and no dialog opens', async () => {
		answerRevoke(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too many requests; retry after the seconds in Retry-After',
				{ headers: { 'Retry-After': '30' } },
			),
		);
		const { user } = renderRevoke(BOB);

		await user.click(trigger('Revoke the keys of bob@example.com…'));

		expect(await screen.findByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 30 s.',
		);
		expect(trigger('Revoke the keys of bob@example.com…')).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('WHEN the revoke hits the rate limit THEN the dialog shows the wait in minutes from 2 minutes and the confirm refuses a press or Enter', async () => {
		const revoke = answerRevoke429(150);
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);

		await user.click(confirmButton(dialog));

		expect(await within(dialog).findByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 3 min.',
		);
		expect(confirmButton(dialog)).toHaveAttribute('aria-disabled', 'true');
		await user.click(confirmButton(dialog));
		await user.keyboard('{Enter}');
		await settle();
		expect(revoke.revokes()).toHaveLength(1);
		expect(dialog).not.toHaveTextContent(OUTCOME_UNKNOWN);
	});

	it('WHEN the phrase is made wrong during a wait THEN a press on the confirm is ignored, so focus stays on it', async () => {
		const revoke = answerRevoke((body) =>
			body.dryRun
				? ok({ matched: 57, revoked: 0 })
				: fail(
						HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
						'TOO_MANY_REQUESTS',
						'Too many requests; retry after the seconds in Retry-After',
						{ headers: { 'Retry-After': '30' } },
					),
		);
		const { user } = renderRevoke(EVERYONE);
		const dialog = await openConfirm(user);
		const phrase = within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`);
		await user.type(phrase, PHRASE);
		await user.click(confirmButton(dialog));
		await within(dialog).findByRole('timer');

		await user.type(phrase, '{Backspace}');
		await user.click(confirmButton(dialog));
		await settle();

		expect(confirmButton(dialog)).toHaveFocus();
		expect(revoke.revokes()).toHaveLength(1);
	});

	it('WHEN the revoke\'s wait ends THEN the confirm takes presses again and "You can try again now." is read out in the dialog, from a region there from the start', async () => {
		vi.useRealTimers();
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		vi.setSystemTime(new Date(NOW));
		answerRevoke429(2);
		const { user } = renderRevoke(BOB);
		const dialog = await openConfirm(user);
		const status = within(dialog).getByRole('status');
		expect(status).toBeEmptyDOMElement();

		await user.click(confirmButton(dialog));
		await within(dialog).findByRole('timer');
		expect(status).toBeEmptyDOMElement();

		act(() => vi.advanceTimersByTime(2000));
		expect(status).toHaveTextContent('You can try again now.');
		expect(confirmButton(dialog)).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN a 429 comes without Retry-After THEN the short-wait copy shows', async () => {
		answerRevoke(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too many requests',
			),
		);
		const { user } = renderRevoke(BOB);

		await user.click(trigger('Revoke the keys of bob@example.com…'));

		expect(await screen.findByRole('alert')).toHaveTextContent(
			'Too many requests — try again shortly.',
		);
	});

	it('WHEN the API refuses the email (400 VALIDATION_FAILED) THEN the validation copy shows', async () => {
		answerRevoke(() =>
			fail(
				HTTP_STATUS_CODES.BAD_REQUEST,
				'VALIDATION_FAILED',
				'Request validation failed',
				{ details: ['email: Invalid email address'] },
			),
		);
		const { user } = renderRevoke(BOB);

		await user.click(trigger('Revoke the keys of bob@example.com…'));

		expect(await screen.findByRole('alert')).toHaveTextContent(
			"Some fields aren't valid.",
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('WHEN the dry run gets no answer THEN only the network toast shows and no dialog opens', async () => {
		server.use(http.post(REVOKE_URL, () => HttpResponse.error()));
		const toastError = vi.spyOn(toast, 'error');
		const { user } = renderRevoke(BOB);

		await user.click(trigger('Revoke the keys of bob@example.com…'));

		await waitFor(() =>
			expect(toastError).toHaveBeenCalledExactlyOnceWith(
				NETWORK_ERROR_MESSAGE,
				{ id: expect.any(String) },
			),
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(trigger('Revoke the keys of bob@example.com…')).toBeEnabled();
	});
});

describe('AdminRevokeApiKeys: focus', () => {
	const closes: [
		string,
		(user: UserEvent, dialog: HTMLElement) => Promise<void>,
	][] = [
		[
			'Cancel',
			(user, dialog) =>
				user.click(within(dialog).getByRole('button', { name: 'Cancel' })),
		],
		['Escape', (user) => user.keyboard('{Escape}')],
		[
			'its close button',
			(user, dialog) =>
				user.click(within(dialog).getByRole('button', { name: 'Close' })),
		],
		['a finished revoke', (user, dialog) => user.click(confirmButton(dialog))],
	];

	it.each(closes)(
		'WHEN the dialog is closed by %s THEN focus goes back to the button that opened it',
		async (_, close) => {
			answerRevoke();
			const { user } = renderRevoke(BOB);
			const dialog = await openConfirm(
				user,
				'Revoke the keys of bob@example.com…',
			);

			await close(user, dialog);

			await waitFor(() =>
				expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
			);
			expect(trigger('Revoke the keys of bob@example.com…')).toHaveFocus();
		},
	);
});

describe('AdminRevokeApiKeys: the phrase', () => {
	it('WHEN Enter is pressed in the field on a wrong phrase THEN the mismatch is read out as an alert, and again on the next Enter', async () => {
		const revoke = answerRevoke(() => ok({ matched: 57, revoked: 0 }));
		const { user } = renderRevoke(EVERYONE);
		const dialog = await openConfirm(user);
		const phrase = within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`);

		await user.type(phrase, 'revoke every{Enter}');
		const first = await within(dialog).findByRole('alert');
		expect(first).toHaveTextContent(`Type “${PHRASE}” exactly as shown.`);
		expect(phrase).toHaveFocus();

		await user.keyboard('{Enter}');

		await waitFor(() =>
			expect(within(dialog).getByRole('alert')).not.toBe(first),
		);
		expect(within(dialog).getByRole('alert')).toHaveTextContent(
			`Type “${PHRASE}” exactly as shown.`,
		);
		expect(phrase).toHaveAccessibleDescription(
			`Type “${PHRASE}” exactly as shown.`,
		);
		expect(revoke.revokes()).toHaveLength(0);
	});
});

// Radix keeps a closing dialog mounted until its exit animation ends, which jsdom never plays.
function holdDialogExit(): void {
	const computed = window.getComputedStyle.bind(window);
	vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
		const styles = computed(element, pseudo);
		if (element.getAttribute('role') !== 'dialog') return styles;
		return new Proxy(styles, {
			get: (target, property) =>
				property === 'animationName'
					? `dialog-${element.getAttribute('data-state')}`
					: Reflect.get(target, property, target),
		});
	});
}

describe('AdminRevokeApiKeys: the phrase on a reopen', () => {
	it('WHEN the dialog is reopened while the last one still fades out THEN the phrase typed in it is gone', async () => {
		holdDialogExit();
		const revoke = answerRevoke(() => ok({ matched: 57, revoked: 0 }));
		const { user } = renderRevoke(EVERYONE);
		const first = await openConfirm(user);
		await user.type(
			within(first).getByLabelText(`Type “${PHRASE}” to confirm`),
			PHRASE,
		);
		await user.click(within(first).getByRole('button', { name: 'Cancel' }));
		expect(first).toBeInTheDocument();
		expect(first).toHaveAttribute('data-state', 'closed');

		// Aria-hidden by the closing dialog, so it has no accessible name to be found by.
		await user.click(
			screen.getByText("Revoke every account's keys…", { selector: 'button' }),
		);
		await waitFor(() => expect(revoke.dryRuns()).toHaveLength(2));
		const second = await screen.findByRole('dialog');

		expect(second).toBe(first);
		expect(
			within(second).getByLabelText(`Type “${PHRASE}” to confirm`),
		).toHaveValue('');
	});
});

describe('AdminRevokeApiKeys: a target change mid-revoke', () => {
	it('WHEN the email filter changes while the revoke runs THEN the dialog stays on Revoking… until the answer, which is told for the email it was sent for', async () => {
		const held = deferred();
		const revoke = answerRevoke(async (body) => {
			if (!body.dryRun) await held.promise;
			return ok(
				body.dryRun ? { matched: 3, revoked: 0 } : { matched: 3, revoked: 3 },
			);
		});
		const { user, retarget } = renderRevoke(BOB);
		const dialog = await openConfirm(user);
		await user.click(confirmButton(dialog));
		await within(dialog).findByRole('button', { name: 'Revoking…' });

		retarget(ALICE);
		await act(settle);

		expect(screen.getByRole('dialog')).toBe(dialog);
		expect(
			within(dialog).getByRole('button', { name: 'Revoking…' }),
		).toBeInTheDocument();

		await act(async () => {
			held.resolve();
			await settle();
		});

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.getByRole('status')).toHaveTextContent(
			'Revoked 3 keys of bob@example.com.',
		);
		expect(revoke.revokes()).toStrictEqual([
			{ email: 'bob@example.com', dryRun: false },
		]);
	});
});

describe('AdminRevokeApiKeys: the phrase before a submit', () => {
	it('WHEN a wrong phrase is typed but not yet submitted THEN the field shows no error', async () => {
		answerRevoke(() => ok({ matched: 57, revoked: 0 }));
		const { user } = renderRevoke(EVERYONE);
		const dialog = await openConfirm(user);
		const phrase = within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`);

		await user.type(phrase, 'revoke all');

		expect(phrase).toHaveAttribute('aria-invalid', 'false');
		expect(phrase).not.toHaveAccessibleDescription();
		expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
	});
});

const lostWarning = (whose: string) =>
	`It isn't known whether ${whose} were revoked: Relay's answer didn't come through. The list reloads to show where they stand, and the next press counts again before revoking.`;

async function loseRevokeUnderAnotherTarget(
	from: RevokeTarget,
	to: RevokeTarget,
	lost: () => Response = () => HttpResponse.error(),
) {
	const held = deferred();
	const revoke = answerRevoke(async (body) => {
		if (body.dryRun) return ok({ matched: 3, revoked: 0 });
		await held.promise;
		return lost();
	});
	const rendered = renderRevoke(from);
	const dialog = await openConfirm(rendered.user);
	if (from.kind === 'every-account') {
		await rendered.user.type(
			within(dialog).getByLabelText(`Type “${PHRASE}” to confirm`),
			PHRASE,
		);
	}
	await rendered.user.click(confirmButton(dialog));
	await within(dialog).findByRole('button', { name: 'Revoking…' });

	rendered.retarget(to);
	await act(async () => {
		held.resolve();
		await settle();
	});
	return { ...rendered, revoke };
}

describe('AdminRevokeApiKeys: a lost revoke under another target', () => {
	it.each(LOST_ANSWERS)(
		'WHEN the email filter changes during Revoking… and the answer is lost (%s) THEN the dialog closes, the toast shows, and a warning under the button names the email the revoke was sent for',
		async (_, lost) => {
			const toastError = vi.spyOn(toast, 'error');

			const { revoke } = await loseRevokeUnderAnotherTarget(BOB, ALICE, lost);

			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
			expect(screen.getByRole('status')).toHaveTextContent(
				lostWarning('the keys of bob@example.com'),
			);
			expect(toastError).toHaveBeenCalledOnce();
			expect(revoke.revokes()).toStrictEqual([
				{ email: 'bob@example.com', dryRun: false },
			]);
			expect(trigger('Revoke the keys of alice@example.com…')).toHaveAttribute(
				'aria-disabled',
				'false',
			);
		},
	);

	it('WHEN an every-account revoke loses its answer after an email is set THEN the warning names every account', async () => {
		await loseRevokeUnderAnotherTarget(EVERYONE, BOB);

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.getByRole('status')).toHaveTextContent(
			lostWarning("every account's keys"),
		);
	});

	it('WHEN the email filter changes while the dialog shows a lost answer THEN the dialog closes and the warning stays, under the button', async () => {
		answerRevoke((body) =>
			body.dryRun ? ok({ matched: 3, revoked: 0 }) : HttpResponse.error(),
		);
		const { user, retarget } = renderRevoke(BOB);
		const dialog = await openConfirm(user);
		await user.click(confirmButton(dialog));
		expect(await within(dialog).findByRole('alert')).toHaveTextContent(
			OUTCOME_UNKNOWN,
		);

		retarget(ALICE);
		await act(settle);

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.getByRole('status')).toHaveTextContent(
			lostWarning('the keys of bob@example.com'),
		);
	});

	it('WHEN the warning shows THEN it stays through further filter changes, and goes once the button starts a new count', async () => {
		const { user, retarget } = await loseRevokeUnderAnotherTarget(BOB, ALICE);
		const status = screen.getByRole('status');

		retarget(EVERYONE);
		await act(settle);
		expect(status).toHaveTextContent(
			lostWarning('the keys of bob@example.com'),
		);

		retarget(ALICE);
		await user.click(trigger('Revoke the keys of alice@example.com…'));

		await screen.findByRole('dialog');
		expect(status).toBeEmptyDOMElement();
	});

	it('WHEN the dialog that lost its answer is still fading out THEN the warning is not hidden from screen readers with the rest of the page', async () => {
		holdDialogExit();

		await loseRevokeUnderAnotherTarget(BOB, ALICE);

		const status = screen.getByText(lostWarning('the keys of bob@example.com'));
		expect(screen.getByRole('dialog', { hidden: true })).toHaveAttribute(
			'data-state',
			'closed',
		);
		expect(status.closest('[aria-hidden="true"]')).toBeNull();
	});
});
