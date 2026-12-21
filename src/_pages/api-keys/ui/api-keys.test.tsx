import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiKeyApi } from '@/entities/api-key';

import { apiUrl, fail, ok, server, TEST_REQUEST_ID } from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES, ROUTING_PATH } from '@/shared/config';
import { formatDate } from '@/shared/lib';

import { answerBilling, answerList, keyBilling } from '@/__tests__/api-keys';
import { deferred, waitForCountdown } from '@/__tests__/async';
import { apiKey, createdApiKey } from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { renderWithProviders } from '@/__tests__/test-utils';

import { ApiKeysPage } from './api-keys';

const LIST_URL = `${apiUrl}${API_ROUTES.API_KEYS.LIST}`;

const NOW = new Date('2026-12-06T12:00:00.000Z');

const ACTIVE = apiKey({
	name: 'Shop sync',
	prefix: 'relay_AbC123',
	scopes: ['read'],
	createdAt: '2026-12-05T08:00:00.000Z',
	lastUsedAt: '2026-12-06T11:57:00.000Z',
});
const REVOKED = apiKey({
	name: 'Old sync',
	prefix: 'relay_Old456',
	scopes: ['read', 'write'],
	createdAt: '2026-11-20T08:00:00.000Z',
	lastUsedAt: null,
	revokedAt: '2026-12-02T12:00:00.000Z',
});

const OFF = apiKey({
	name: 'Spare sync',
	prefix: 'relay_Off789',
	scopes: ['write'],
	createdAt: '2026-11-25T08:00:00.000Z',
	disabledAt: '2026-12-04T00:00:00.000Z',
});

const FREE_FULL_HINT =
	'Your Free plan allows 1 API key. Revoke one, or upgrade for 5.';
const PRO_FULL_HINT =
	'Your Pro plan allows 5 API keys. Revoke one to make another.';

function renderPage() {
	const user = userEvent.setup();
	return { user, ...renderWithProviders(<ApiKeysPage />) };
}

const newKeyButton = () => screen.getByRole('button', { name: 'New key' });

const keysSection = () => screen.getByRole('region', { name: 'Your keys' });

const usageSection = () =>
	screen.getByRole('region', { name: 'Using your key' });

function rowOf(name: string): HTMLElement {
	const row = screen.getByRole('cell', { name }).closest('tr');
	if (!row) throw new Error(`No row for ${name}`);
	return row;
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	answerBilling([keyBilling('FREE', 0)]);
});

afterEach(() => {
	vi.useRealTimers();
});

describe('ApiKeysPage', () => {
	it('WHEN the account has no keys yet THEN the empty state shows and "New key" is enabled', async () => {
		answerList([[]]);
		renderPage();

		expect(await screen.findByText('No API keys yet')).toBeInTheDocument();
		expect(
			screen.getByText(
				'A key lets a script, such as your store’s sync, work with your catalogue. Create your first one with New key.',
			),
		).toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false');
		expect(newKeyButton()).not.toHaveAccessibleDescription();
	});

	it('WHEN the list has not answered yet THEN it shows as loading and "New key" is disabled', async () => {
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
		const regions = watchLiveRegions();
		renderPage();

		regions.expectReadOut(
			within(keysSection()).getByRole('status'),
			'Loading API keys…',
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');

		release();
		expect(await screen.findByText('No API keys yet')).toBeInTheDocument();
		expect(screen.queryByText('Loading API keys…')).not.toBeInTheDocument();
	});

	it('WHEN the list answers THEN every key shows in the order the API sent, with its name, prefix, scopes, dates and status', async () => {
		answerList([[ACTIVE, REVOKED]]);
		renderPage();

		const table = await screen.findByRole('table', { name: 'API keys' });
		const headers = within(table)
			.getAllByRole('columnheader')
			.map((header) => header.textContent);
		expect(headers).toStrictEqual([
			'Name',
			'Key',
			'Scopes',
			'Created',
			'Last used',
			'Status',
			'Actions',
		]);

		const rows = within(table).getAllByRole('row').slice(1);
		expect(rows).toHaveLength(2);
		expect(rows[0]).toBe(rowOf('Shop sync'));
		expect(rows[1]).toBe(rowOf('Old sync'));

		const active = within(rows[0]);
		expect(active.getByText('relay_AbC123…')).toBeInTheDocument();
		expect(
			within(active.getByRole('list', { name: 'Scopes' }))
				.getAllByRole('listitem')
				.map((item) => item.textContent),
		).toStrictEqual(['Read']);
		expect(active.getByText(formatDate(ACTIVE.createdAt))).toHaveAttribute(
			'datetime',
			ACTIVE.createdAt,
		);
		expect(active.getByText('3 minutes ago')).toBeInTheDocument();
		expect(active.getByText('Active')).toBeInTheDocument();

		const revoked = within(rows[1]);
		expect(revoked.getByText('relay_Old456…')).toBeInTheDocument();
		expect(
			within(revoked.getByRole('list', { name: 'Scopes' }))
				.getAllByRole('listitem')
				.map((item) => item.textContent),
		).toStrictEqual(['Read', 'Write']);
		expect(revoked.getByText('Never')).toBeInTheDocument();
		expect(revoked.getByText('Revoked')).toBeInTheDocument();
		expect(revoked.getByText(formatDate(REVOKED.revokedAt!))).toHaveAttribute(
			'datetime',
			REVOKED.revokedAt,
		);
	});

	it('WHEN a key is off on the plan THEN its row says so, links "upgrade to use it" to billing, and still offers Revoke', async () => {
		answerList([[ACTIVE, OFF, REVOKED]]);
		renderPage();

		await screen.findByRole('table', { name: 'API keys' });
		const off = within(rowOf('Spare sync'));
		expect(off.getByText('Off on your plan')).toBeVisible();
		expect(off.queryByText('Active')).not.toBeInTheDocument();
		expect(
			off.getByRole('link', { name: 'upgrade to use it' }),
		).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);
		expect(
			off.getByRole('button', { name: 'Revoke Spare sync' }),
		).toBeInTheDocument();
	});

	it('WHEN no listed key is active THEN the table, with no control left in it, is still a keyboard stop so it can be scrolled sideways', async () => {
		answerList([[REVOKED]]);
		renderPage();

		const table = await screen.findByRole('table', { name: 'API keys' });
		expect(within(table).queryByRole('button')).not.toBeInTheDocument();
		const scrollRegion = screen.getByRole('region', { name: 'API keys' });
		expect(scrollRegion).toContainElement(table);
		expect(scrollRegion).toHaveAttribute('tabindex', '0');
	});

	it('WHEN a Free account\'s one key is active THEN only its row can be revoked and "New key" waits for the revoke, offering an upgrade', async () => {
		answerList([[ACTIVE, REVOKED]]);
		answerBilling([keyBilling('FREE', 1)]);
		renderPage();

		await screen.findByRole('table', { name: 'API keys' });
		expect(
			within(rowOf('Shop sync')).getByRole('button', {
				name: 'Revoke Shop sync',
			}),
		).toBeInTheDocument();
		expect(
			within(rowOf('Old sync')).queryByRole('button', { name: /Revoke/ }),
		).not.toBeInTheDocument();
		await waitFor(() =>
			expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT),
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByRole('link', { name: 'upgrade' })).toHaveAttribute(
			'href',
			ROUTING_PATH.SETTINGS.BILLING,
		);
	});

	it('WHEN a Pro account uses 2 of its 5 keys THEN "New key" is enabled beside them', async () => {
		answerList([[ACTIVE, apiKey({ name: 'Warehouse' }), REVOKED]]);
		answerBilling([keyBilling('PRO', 2)]);
		renderPage();

		await screen.findByRole('table', { name: 'API keys' });
		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(newKeyButton()).not.toHaveAccessibleDescription();
	});

	it('WHEN a Pro account uses all 5 of its keys THEN "New key" is disabled with the Pro hint, and no upgrade', async () => {
		const keys = [1, 2, 3, 4, 5].map((n) => apiKey({ name: `Sync ${n}` }));
		answerList([keys]);
		answerBilling([keyBilling('PRO', 5)]);
		renderPage();

		await screen.findByRole('table', { name: 'API keys' });
		await waitFor(() =>
			expect(newKeyButton()).toHaveAccessibleDescription(PRO_FULL_HINT),
		);
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(
			screen.queryByRole('link', { name: 'upgrade' }),
		).not.toBeInTheDocument();
	});

	it('WHEN GET /billing fails THEN the keys still show and "New key" is enabled, leaving the limit to the API', async () => {
		answerList([[ACTIVE]]);
		answerBilling([
			() =>
				fail(
					HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
					'INTERNAL_ERROR',
					'Internal server error',
				),
		]);
		renderPage();

		await screen.findByRole('table', { name: 'API keys' });
		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(rowOf('Shop sync')).toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN GET /billing has not answered yet THEN the keys show while "New key" waits for the plan', async () => {
		answerList([[ACTIVE]]);
		const answer = deferred();
		answerBilling([
			async () => {
				await answer.promise;
				return ok(keyBilling('PRO', 1));
			},
		]);
		renderPage();

		await screen.findByRole('table', { name: 'API keys' });
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');

		answer.resolve();
		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
	});

	it('WHEN a Pro account at its 5 keys revokes one THEN "New key" turns enabled once the refetched plan counts 4, not before', async () => {
		const keys = [1, 2, 3, 4, 5].map((n) => apiKey({ name: `Sync ${n}` }));
		const revokedNow = { ...keys[0], revokedAt: '2026-12-06T12:00:00.000Z' };
		answerList([keys, [revokedNow, ...keys.slice(1)]]);
		const refetched = deferred();
		const plan = answerBilling([
			keyBilling('PRO', 5),
			async () => {
				await refetched.promise;
				return ok(keyBilling('PRO', 4));
			},
		]);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(keys[0].id)}`, () =>
				ok(revokedNow),
			),
		);
		const { user } = renderPage();

		await user.click(
			await screen.findByRole('button', { name: 'Revoke Sync 1' }),
		);
		await user.click(
			within(
				screen.getByRole('dialog', { name: 'Revoke this API key?' }),
			).getByRole('button', { name: 'Revoke key' }),
		);
		await waitFor(() =>
			expect(within(rowOf('Sync 1')).getByText('Revoked')).toBeVisible(),
		);
		await waitFor(() => expect(plan.calls()).toBe(2));
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(newKeyButton()).toHaveAccessibleDescription(PRO_FULL_HINT);

		refetched.resolve();
		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(newKeyButton()).not.toHaveAccessibleDescription();
	});

	it('WHEN the active key is revoked after the confirm THEN the list shows it revoked and "New key" turns enabled, so a new key can follow', async () => {
		const revokedNow = { ...ACTIVE, revokedAt: '2026-12-06T12:00:00.000Z' };
		const list = answerList([[ACTIVE], [revokedNow]]);
		answerBilling([keyBilling('FREE', 1), keyBilling('FREE', 0)]);
		let revokes = 0;
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`, () => {
				revokes += 1;
				return ok(revokedNow);
			}),
		);
		const { user } = renderPage();

		await user.click(
			await screen.findByRole('button', { name: 'Revoke Shop sync' }),
		);
		expect(revokes).toBe(0);
		const confirm = screen.getByRole('dialog', {
			name: 'Revoke this API key?',
		});
		await user.click(
			within(confirm).getByRole('button', { name: 'Revoke key' }),
		);

		await waitFor(() =>
			expect(within(rowOf('Shop sync')).getByText('Revoked')).toBeVisible(),
		);
		expect(revokes).toBe(1);
		expect(list.calls()).toBe(2);
		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(newKeyButton()).not.toHaveAccessibleDescription();
	});

	it('WHEN the revoke is confirmed THEN focus goes back to Revoke and, once the reload removes it, on to "New key", never to the page', async () => {
		const revokedNow = { ...ACTIVE, revokedAt: '2026-12-06T12:00:00.000Z' };
		answerList([[ACTIVE], [revokedNow]]);
		answerBilling([keyBilling('FREE', 1), keyBilling('FREE', 0)]);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.REVOKE(ACTIVE.id)}`, () =>
				ok(revokedNow),
			),
		);
		const { user } = renderPage();

		await user.click(
			await screen.findByRole('button', { name: 'Revoke Shop sync' }),
		);
		await user.click(
			within(
				screen.getByRole('dialog', { name: 'Revoke this API key?' }),
			).getByRole('button', { name: 'Revoke key' }),
		);

		await waitFor(() =>
			expect(within(rowOf('Shop sync')).getByText('Revoked')).toBeVisible(),
		);
		await waitFor(() => expect(newKeyButton()).toHaveFocus());
	});

	it('WHEN Done closes the new key\'s secret THEN focus goes back to "New key", which now refuses presses and says why, not to the page', async () => {
		const created = apiKey({ name: 'Shop sync', scopes: ['read'] });
		answerList([[REVOKED], [created, REVOKED]]);
		answerBilling([keyBilling('FREE', 0), keyBilling('FREE', 1)]);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.CREATE}`, () =>
				ok(createdApiKey(created), { status: HTTP_STATUS_CODES.CREATED }),
			),
		);
		const { user } = renderPage();

		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		await user.click(newKeyButton());
		const form = await screen.findByRole('dialog', { name: 'New API key' });
		await user.type(within(form).getByLabelText('Name'), 'Shop sync');
		await user.click(within(form).getByRole('checkbox', { name: 'Read' }));
		await user.click(within(form).getByRole('button', { name: 'Create key' }));
		const secret = await screen.findByRole('dialog', {
			name: 'Your new API key',
		});
		// The open dialog hides the page from the accessibility tree.
		await screen.findByRole('cell', { name: 'Shop sync', hidden: true });
		await user.click(within(secret).getByRole('button', { name: 'Done' }));

		await waitFor(() => expect(newKeyButton()).toHaveFocus());
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(newKeyButton()).toHaveAccessibleDescription(FREE_FULL_HINT);
	});

	it('WHEN the list fails THEN its error shows with the reference, and Retry loads the keys', async () => {
		let release!: () => void;
		const answered = new Promise<void>((resolve) => {
			release = resolve;
		});
		const list = answerList([
			() =>
				fail(
					HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
					'INTERNAL_ERROR',
					'Internal server error',
				),
			async () => {
				await answered;
				return ok([ACTIVE]);
			},
		]);
		const { user } = renderPage();

		const alert = await within(keysSection()).findByRole('alert');
		expect(alert).toHaveTextContent('Something went wrong. Please try again.');
		expect(alert).toHaveTextContent(`Reference: ${TEST_REQUEST_ID}`);
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');

		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		expect(
			await within(keysSection()).findByText('Loading API keys…'),
		).toHaveAttribute('role', 'status');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();

		release();
		expect(
			await screen.findByRole('table', { name: 'API keys' }),
		).toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(list.calls()).toBe(2);
	});

	it('WHEN a refetch fails THEN the loaded keys stay, with the error under them', async () => {
		answerBilling([keyBilling('FREE', 1)]);
		answerList([
			[ACTIVE],
			() =>
				fail(
					HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
					'INTERNAL_ERROR',
					'Internal server error',
				),
		]);
		const { store } = renderPage();

		await screen.findByRole('table', { name: 'API keys' });
		store.dispatch(
			apiKeyApi.util.invalidateTags([{ type: 'ApiKey', id: 'LIST' }]),
		);

		const alert = await within(keysSection()).findByRole('alert');
		expect(alert).toHaveTextContent('Something went wrong. Please try again.');
		expect(alert).toHaveTextContent(`Reference: ${TEST_REQUEST_ID}`);
		expect(rowOf('Shop sync')).toBeInTheDocument();
		expect(newKeyButton()).toHaveAttribute('aria-disabled', 'true');
	});

	it('WHEN the list answers 429 with Retry-After THEN the wait counts down and Retry does nothing until it ends (X-429-01)', async () => {
		vi.useRealTimers();
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		vi.setSystemTime(NOW);
		const list = answerList([
			() =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '30' },
				}),
		]);
		renderPage();

		const alert = await within(keysSection()).findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(30_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(list.calls()).toBe(1);
	});

	it('WHEN the plan has room for another key THEN rotation above the list is create, move the scripts, then revoke', async () => {
		answerList([[ACTIVE]]);
		answerBilling([keyBilling('PRO', 1)]);
		renderPage();

		await waitFor(() =>
			expect(newKeyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(
			within(keysSection()).getByText(
				'To rotate a key, create the new one, move your scripts to it, then revoke the old one.',
			),
		).toBeInTheDocument();
	});

	it('WHEN the account is at its key limit THEN rotation above the list is revoke first, then create, and says why and what stops', async () => {
		answerList([[ACTIVE]]);
		answerBilling([keyBilling('FREE', 1)]);
		renderPage();

		expect(
			await within(keysSection()).findByText(
				'Your plan has no room for another key, so to rotate one, revoke the old key first, then create the new one. Scripts using the old key stop working until they get the new one.',
			),
		).toBeInTheDocument();
		expect(
			within(keysSection()).queryByText(
				/create the new one, move your scripts/,
			),
		).not.toBeInTheDocument();
	});

	it('WHEN the page shows THEN the usage block uses the configured base URL and a placeholder, never a key', async () => {
		answerList([[ACTIVE]]);
		renderPage();
		await screen.findByRole('table', { name: 'API keys' });

		const usage = usageSection();
		expect(apiUrl).toBe('http://localhost:3000');
		expect(within(usage).getByText(apiUrl)).toBeInTheDocument();
		expect(
			within(usage).getByText('Authorization: Bearer relay_…'),
		).toBeInTheDocument();
		expect(usage).toHaveTextContent(
			`curl "${apiUrl}/jobs?limit=1" \\ -H "Authorization: Bearer $RELAY_API_KEY"`,
		);
		expect(
			within(usage).getByRole('link', { name: /API reference/ }),
		).toHaveAttribute('href', `${apiUrl}/docs`);
		expect(usage).not.toHaveTextContent(ACTIVE.prefix);
	});

	it('WHEN the page shows THEN the usage block says what Read and Write allow, and where a key never works', async () => {
		answerList([[]]);
		renderPage();

		const usage = usageSection();
		expect(
			within(usage).getByText(
				'Read jobs, pipelines and products (the GET requests).',
			),
		).toBeInTheDocument();
		expect(
			within(usage).getByText(
				'Start, cancel and retry jobs, start pipelines and get upload slips (the POST requests).',
			),
		).toBeInTheDocument();
		expect(
			within(usage).getByText(
				/Neither works for signing in, managing keys, admin pages or live updates/,
			),
		).toBeInTheDocument();
		await screen.findByText('No API keys yet');
	});
});
