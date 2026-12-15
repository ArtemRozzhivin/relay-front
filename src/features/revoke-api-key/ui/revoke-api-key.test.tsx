import type { JSX } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiKeyStatus, useGetApiKeys } from '@/entities/api-key';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import {
	API_ROUTES,
	HTTP_STATUS_CODES,
	NETWORK_ERROR_MESSAGE,
} from '@/shared/config';
import { toast } from '@/shared/ui';

import { answerList } from '@/__tests__/api-keys';
import { deferred, settle } from '@/__tests__/async';
import { apiKey } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { RevokeApiKey } from './revoke-api-key';

const ACTIVE = apiKey({ name: 'Shop sync', prefix: 'relay_AbC123' });
const REVOKED_AT = '2026-12-02T09:30:00.000Z';
const ACTIVE_REVOKED = { ...ACTIVE, revokedAt: REVOKED_AT };
const OLD = apiKey({ name: 'Old sync', revokedAt: '2026-11-30T08:00:00.000Z' });
const OFF = apiKey({
	name: 'Spare sync',
	prefix: 'relay_Off789',
	disabledAt: '2026-12-10T09:00:00.000Z',
});
const OFF_REVOKED = { ...OFF, revokedAt: '2026-12-11T09:30:00.000Z' };

const LIST_URL = `${apiUrl}${API_ROUTES.API_KEYS.LIST}`;
const REVOKE_URL = `${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`;

function KeyRows(): JSX.Element {
	const { apiKeys } = useGetApiKeys();
	return (
		<ul aria-label="Keys">
			{apiKeys?.map((key) => (
				<li key={key.id} aria-label={key.name}>
					{apiKeyStatus(key)}
					<RevokeApiKey apiKey={key} />
				</li>
			))}
		</ul>
	);
}

function renderRows() {
	const user = userEvent.setup();
	return { user, ...renderWithProviders(<KeyRows />) };
}

function answerRevoke(respond: () => Response | Promise<Response>): {
	calls: () => number;
} {
	let calls = 0;
	server.use(
		http.post(REVOKE_URL, () => {
			calls += 1;
			return respond();
		}),
	);
	return { calls: () => calls };
}

async function openConfirm(user: UserEvent): Promise<HTMLElement> {
	await user.click(
		await screen.findByRole('button', { name: 'Revoke Shop sync' }),
	);
	return screen.getByRole('dialog', { name: 'Revoke this API key?' });
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('RevokeApiKey', () => {
	it('WHEN Revoke is pressed THEN a confirmation names the key and warns, as its accessible description, that it cannot be undone, and nothing is sent yet', async () => {
		answerList([[ACTIVE]]);
		const revoke = answerRevoke(() => ok(ACTIVE_REVOKED));

		const { user } = renderRows();
		const dialog = await openConfirm(user);

		expect(dialog).toHaveTextContent(
			"Anything using Shop sync (relay_AbC123…) stops working on its very next request. You can't undo this.",
		);
		expect(dialog).toHaveAccessibleDescription(
			/^Anything using Shop sync .+ stops working on its very next request\. You can't undo this\.$/,
		);
		expect(
			within(dialog).getByRole('button', { name: 'Revoke key' }),
		).toBeEnabled();
		await settle();
		expect(revoke.calls()).toBe(0);
	});

	it('WHEN the confirmation is cancelled THEN nothing is sent and the key stays active', async () => {
		const list = answerList([[ACTIVE]]);
		const revoke = answerRevoke(() => ok(ACTIVE_REVOKED));

		const { user } = renderRows();
		const dialog = await openConfirm(user);
		await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		await settle();
		expect(revoke.calls()).toBe(0);
		expect(list.calls()).toBe(1);
		expect(
			screen.getByRole('listitem', { name: 'Shop sync' }),
		).toHaveTextContent('active');
	});

	it('WHEN the revoke is confirmed THEN it is sent once, the dialog closes, "API key revoked." is toasted and the list shows the key revoked, without a Revoke button', async () => {
		const list = answerList([
			[ACTIVE, OLD],
			[ACTIVE_REVOKED, OLD],
		]);
		const revoke = answerRevoke(() => ok(ACTIVE_REVOKED));
		const toastSuccess = vi.spyOn(toast, 'success');

		const { user } = renderRows();
		const dialog = await openConfirm(user);
		await user.click(
			within(dialog).getByRole('button', { name: 'Revoke key' }),
		);

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		await waitFor(() =>
			expect(
				screen.getByRole('listitem', { name: 'Shop sync' }),
			).toHaveTextContent('revoked'),
		);
		expect(revoke.calls()).toBe(1);
		expect(list.calls()).toBe(2);
		expect(toastSuccess).toHaveBeenCalledExactlyOnceWith('API key revoked.');
		expect(
			screen.queryByRole('button', { name: /^Revoke/ }),
		).not.toBeInTheDocument();
	});

	it('WHEN the key no longer exists (404 API_KEY_NOT_FOUND) THEN "This key no longer exists." is toasted once, the dialog closes and the list is fetched again', async () => {
		const list = answerList([[ACTIVE, OLD], [OLD]]);
		answerRevoke(() =>
			fail(
				HTTP_STATUS_CODES.NOT_FOUND,
				'API_KEY_NOT_FOUND',
				'API key not found',
			),
		);
		const toastError = vi.spyOn(toast, 'error');
		const toastSuccess = vi.spyOn(toast, 'success');

		const { user } = renderRows();
		const dialog = await openConfirm(user);
		await user.click(
			within(dialog).getByRole('button', { name: 'Revoke key' }),
		);

		await waitFor(() =>
			expect(
				screen.queryByRole('listitem', { name: 'Shop sync' }),
			).not.toBeInTheDocument(),
		);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(list.calls()).toBe(2);
		expect(toastError).toHaveBeenCalledExactlyOnceWith(
			'This key no longer exists.',
		);
		expect(toastSuccess).not.toHaveBeenCalled();
	});

	it('WHEN the revoke fails unexpectedly (500) THEN the toast carries the reference, the dialog stays open to try again and the list is not fetched again', async () => {
		const list = answerList([[ACTIVE]]);
		answerRevoke(() =>
			fail(
				HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
				'INTERNAL_ERROR',
				'Internal server error',
				{ requestId: 'req-456' },
			),
		);
		const toastError = vi.spyOn(toast, 'error');

		const { user } = renderRows();
		const dialog = await openConfirm(user);
		await user.click(
			within(dialog).getByRole('button', { name: 'Revoke key' }),
		);

		await waitFor(() =>
			expect(toastError).toHaveBeenCalledExactlyOnceWith(
				'Something went wrong. Reference: req-456',
			),
		);
		expect(
			await within(dialog).findByRole('button', { name: 'Revoke key' }),
		).toBeEnabled();
		await settle();
		expect(list.calls()).toBe(1);
	});

	it('WHEN the revoke gets no answer THEN only the network toast shows and the dialog stays open', async () => {
		answerList([[ACTIVE]]);
		server.use(http.post(REVOKE_URL, () => HttpResponse.error()));
		const toastError = vi.spyOn(toast, 'error');

		const { user } = renderRows();
		const dialog = await openConfirm(user);
		await user.click(
			within(dialog).getByRole('button', { name: 'Revoke key' }),
		);

		await waitFor(() =>
			expect(toastError).toHaveBeenCalledExactlyOnceWith(
				NETWORK_ERROR_MESSAGE,
				{ id: expect.any(String) },
			),
		);
		expect(
			screen.getByRole('dialog', { name: 'Revoke this API key?' }),
		).toBeVisible();
	});

	it('WHEN the revoke is in flight THEN the confirm reads Revoking…, keeps focus, is read out, and a press or Enter sends nothing more', async () => {
		answerList([[ACTIVE], [ACTIVE_REVOKED]]);
		const held = deferred();
		const revoke = answerRevoke(async () => {
			await held.promise;
			return ok(ACTIVE_REVOKED);
		});

		const { user } = renderRows();
		const dialog = await openConfirm(user);
		await user.click(
			within(dialog).getByRole('button', { name: 'Revoke key' }),
		);

		const pending = await within(dialog).findByRole('button', {
			name: 'Revoking…',
		});
		expect(pending).toHaveAttribute('aria-disabled', 'true');
		expect(pending).toBeEnabled();
		expect(pending).toHaveFocus();
		expect(within(dialog).getByRole('status')).toHaveTextContent('Revoking…');
		await user.click(pending);
		await user.keyboard('{Enter}');
		expect(pending).toHaveFocus();

		held.resolve();
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(revoke.calls()).toBe(1);
	});

	it('WHEN the confirm is pressed twice before it re-renders THEN one revoke is sent', async () => {
		answerList([[ACTIVE], [ACTIVE_REVOKED]]);
		const revoke = answerRevoke(() => ok(ACTIVE_REVOKED));

		const { user } = renderRows();
		const dialog = await openConfirm(user);
		const button = within(dialog).getByRole('button', { name: 'Revoke key' });
		act(() => {
			button.click();
			button.click();
		});

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		await settle();
		expect(revoke.calls()).toBe(1);
	});

	it('WHEN the key is already revoked THEN no Revoke button shows', async () => {
		answerList([[OLD]]);

		renderRows();

		expect(
			await screen.findByRole('listitem', { name: 'Old sync' }),
		).toHaveTextContent('revoked');
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('WHEN the key is off on the plan THEN Revoke still shows, and its confirmation says the key is already off and stays off after an upgrade', async () => {
		answerList([[OFF]]);
		const revoke = answerRevoke(() => ok(OFF_REVOKED));

		const { user } = renderRows();
		await user.click(
			await screen.findByRole('button', { name: 'Revoke Spare sync' }),
		);
		const dialog = screen.getByRole('dialog', { name: 'Revoke this API key?' });

		expect(dialog).toHaveTextContent(
			"Spare sync (relay_Off789…) is already off on your plan. Revoked, it stays off even if you upgrade. You can't undo this.",
		);
		expect(dialog).toHaveAccessibleDescription(
			/^Spare sync .+ is already off on your plan\. Revoked, it stays off even if you upgrade\. You can't undo this\.$/,
		);
		await settle();
		expect(revoke.calls()).toBe(0);
	});

	it('WHEN a key that is off is revoked THEN its own revoke is sent once and the list shows it revoked, without a Revoke button', async () => {
		const list = answerList([[OFF], [OFF_REVOKED]]);
		let revokes = 0;
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(OFF.id)}`, () => {
				revokes += 1;
				return ok(OFF_REVOKED);
			}),
		);
		const toastSuccess = vi.spyOn(toast, 'success');

		const { user } = renderRows();
		await user.click(
			await screen.findByRole('button', { name: 'Revoke Spare sync' }),
		);
		await user.click(
			within(
				screen.getByRole('dialog', { name: 'Revoke this API key?' }),
			).getByRole('button', { name: 'Revoke key' }),
		);

		await waitFor(() =>
			expect(
				screen.getByRole('listitem', { name: 'Spare sync' }),
			).toHaveTextContent('revoked'),
		);
		expect(revokes).toBe(1);
		expect(list.calls()).toBe(2);
		expect(toastSuccess).toHaveBeenCalledExactlyOnceWith('API key revoked.');
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});
});

function KeysWithNewKey(): JSX.Element {
	const { apiKeys } = useGetApiKeys();
	const canCreate = apiKeys?.every((key) => key.revokedAt !== null) ?? false;
	return (
		<>
			<button type="button" disabled={!canCreate}>
				New key
			</button>
			<KeyRows />
		</>
	);
}

describe('RevokeApiKey: focus', () => {
	it('WHEN the list reloads only after the dialog has closed THEN focus goes back to Revoke, then on to "New key" once the reload removes Revoke, never to the page', async () => {
		const reload = deferred();
		let listCalls = 0;
		server.use(
			http.get(LIST_URL, async () => {
				listCalls += 1;
				if (listCalls === 1) return ok([ACTIVE, OLD]);
				await reload.promise;
				return ok([ACTIVE_REVOKED, OLD]);
			}),
		);
		answerRevoke(() => ok(ACTIVE_REVOKED));
		const user = userEvent.setup();
		renderWithProviders(<KeysWithNewKey />);

		const dialog = await openConfirm(user);
		await user.click(
			within(dialog).getByRole('button', { name: 'Revoke key' }),
		);

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		const revoke = screen.getByRole('button', { name: 'Revoke Shop sync' });
		await waitFor(() => expect(revoke).toHaveFocus());
		await waitFor(() => expect(listCalls).toBe(2));
		await act(settle);
		expect(revoke).toHaveFocus();

		reload.resolve();

		await waitFor(() => expect(revoke).not.toBeInTheDocument());
		expect(screen.getByRole('button', { name: 'New key' })).toHaveFocus();
	});
});
