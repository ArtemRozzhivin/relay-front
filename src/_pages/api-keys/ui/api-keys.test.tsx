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

import { type ApiKey, apiKeyApi } from '@/entities/api-key';

import { apiUrl, fail, ok, server, TEST_REQUEST_ID } from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES } from '@/shared/config';
import { formatDate } from '@/shared/lib';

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

const ACTIVE_KEY_HINT = 'Revoke your current key to create a new one.';

function answerList(answers: (() => Response | Promise<Response>)[]): {
	calls: () => number;
} {
	let calls = 0;
	server.use(
		http.get(LIST_URL, () => {
			const answer = answers[Math.min(calls, answers.length - 1)];
			calls += 1;
			return answer();
		}),
	);
	return { calls: () => calls };
}

const listing = (keys: ApiKey[]) => () => ok(keys);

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
});

afterEach(() => {
	vi.useRealTimers();
});

describe('ApiKeysPage', () => {
	it('WHEN the account has no keys yet THEN the empty state shows and "New key" is enabled', async () => {
		answerList([listing([])]);
		renderPage();

		expect(await screen.findByText('No API keys yet')).toBeInTheDocument();
		expect(
			screen.getByText(
				'Create a key with “New key” to let your own scripts call Relay.',
			),
		).toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
		expect(newKeyButton()).toBeEnabled();
		expect(screen.queryByText(ACTIVE_KEY_HINT)).not.toBeInTheDocument();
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
		expect(newKeyButton()).toBeDisabled();

		release();
		expect(await screen.findByText('No API keys yet')).toBeInTheDocument();
		expect(screen.queryByText('Loading API keys…')).not.toBeInTheDocument();
	});

	it('WHEN the list answers THEN every key shows in the order the API sent, with its name, prefix, scopes, dates and status', async () => {
		answerList([listing([ACTIVE, REVOKED])]);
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

	it('WHEN no listed key is active THEN the table, with no control left in it, is still a keyboard stop so it can be scrolled sideways', async () => {
		answerList([listing([REVOKED])]);
		renderPage();

		const table = await screen.findByRole('table', { name: 'API keys' });
		expect(within(table).queryByRole('button')).not.toBeInTheDocument();
		const scrollRegion = screen.getByRole('region', { name: 'API keys' });
		expect(scrollRegion).toContainElement(table);
		expect(scrollRegion).toHaveAttribute('tabindex', '0');
	});

	it('WHEN a key is active THEN only its row can be revoked and "New key" waits for the revoke', async () => {
		answerList([listing([ACTIVE, REVOKED])]);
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
		expect(newKeyButton()).toBeDisabled();
		expect(within(keysSection()).getByText(ACTIVE_KEY_HINT)).toBeVisible();
	});

	it('WHEN the active key is revoked after the confirm THEN the list shows it revoked and "New key" turns enabled, so a new key can follow', async () => {
		const revokedNow = { ...ACTIVE, revokedAt: '2026-12-06T12:00:00.000Z' };
		const list = answerList([listing([ACTIVE]), listing([revokedNow])]);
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
		expect(newKeyButton()).toBeEnabled();
		expect(screen.queryByText(ACTIVE_KEY_HINT)).not.toBeInTheDocument();
	});

	it('WHEN the revoke is confirmed THEN focus goes back to Revoke and, once the reload removes it, on to "New key", never to the page', async () => {
		const revokedNow = { ...ACTIVE, revokedAt: '2026-12-06T12:00:00.000Z' };
		answerList([listing([ACTIVE]), listing([revokedNow])]);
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

	it('WHEN Done closes the new key\'s secret THEN focus lands on the new key\'s Revoke, since "New key" is disabled now, not on the page', async () => {
		const created = apiKey({ name: 'Shop sync', scopes: ['read'] });
		answerList([listing([REVOKED]), listing([created, REVOKED])]);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.API_KEYS.CREATE}`, () =>
				ok(createdApiKey(created), { status: HTTP_STATUS_CODES.CREATED }),
			),
		);
		const { user } = renderPage();

		await waitFor(() => expect(newKeyButton()).toBeEnabled());
		await user.click(newKeyButton());
		const form = screen.getByRole('dialog', { name: 'New API key' });
		await user.type(within(form).getByLabelText('Name'), 'Shop sync');
		await user.click(within(form).getByRole('checkbox', { name: 'Read' }));
		await user.click(within(form).getByRole('button', { name: 'Create key' }));
		const secret = await screen.findByRole('dialog', {
			name: 'Your new API key',
		});
		// The open dialog hides the page from the accessibility tree.
		await screen.findByRole('cell', { name: 'Shop sync', hidden: true });
		await user.click(within(secret).getByRole('button', { name: 'Done' }));

		expect(newKeyButton()).toBeDisabled();
		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'Revoke Shop sync' }),
			).toHaveFocus(),
		);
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
		expect(newKeyButton()).toBeDisabled();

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
		answerList([
			listing([ACTIVE]),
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
		expect(newKeyButton()).toBeDisabled();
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

		act(() => vi.advanceTimersByTime(30_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(list.calls()).toBe(1);
	});

	it('WHEN the page shows THEN rotation is explained beside the list', async () => {
		answerList([listing([])]);
		renderPage();

		expect(
			within(keysSection()).getByText(
				/To rotate it, revoke the current key, then create a new one/,
			),
		).toBeInTheDocument();
		await screen.findByText('No API keys yet');
	});

	it('WHEN the page shows THEN the usage block uses the configured base URL and a placeholder, never a key', async () => {
		answerList([listing([ACTIVE])]);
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
		answerList([listing([])]);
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
