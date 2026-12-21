import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type AdminApiKey, apiKeyApi } from '@/entities/api-key';
import type { Viewer } from '@/entities/session';

import {
	apiUrl,
	fail,
	ok,
	page,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES } from '@/shared/config';

import { settle, waitForCountdown } from '@/__tests__/async';
import { adminApiKey, adminViewer, viewer } from '@/__tests__/fixtures';
import { inSequence } from '@/__tests__/sequence';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { AdminApiKeysPage } from './admin-api-keys';

const LIST_URL = `${apiUrl}${API_ROUTES.ADMIN.API_KEYS.LIST}`;
const REVOKE_URL = `${apiUrl}${API_ROUTES.ADMIN.API_KEYS.REVOKE}`;

const BOB = {
	id: '0f6f0c1e-7d3a-4b8e-9a51-2c4d6e8f0a1b',
	email: 'bob@example.com',
};
const ALICE = {
	id: '6a1f7c2b-3d4e-4f50-8a6b-7c8d9e0f1a2b',
	email: 'alice@example.com',
};

const BOB_KEY = adminApiKey({ name: 'Bob sync', owner: BOB });
const ALICE_KEY = adminApiKey({
	name: 'Alice script',
	owner: ALICE,
	revokedAt: '2026-11-30T08:00:00.000Z',
});

const ACCESS_COPY = "You don't have access to this page.";
const DESCRIPTION =
	"Every account's API keys, newest first. Revoke one account's keys, or every account's after a leak.";

type ListAnswer = { items: AdminApiKey[]; nextCursor: string | null };

function answerList(answers: ListAnswer[] = [{ items: [], nextCursor: null }]) {
	const queries: string[] = [];
	const next = inSequence(answers);
	server.use(
		http.get(LIST_URL, ({ request }) => {
			const answer = next();
			queries.push(new URL(request.url).searchParams.toString());
			return ok(page(answer.items, answer.nextCursor));
		}),
	);
	return { queries: () => queries };
}

function answerRevoke() {
	const bodies: unknown[] = [];
	server.use(
		http.post(REVOKE_URL, async ({ request }) => {
			const body = (await request.json()) as { dryRun: boolean };
			bodies.push(body);
			return ok(
				body.dryRun ? { matched: 1, revoked: 0 } : { matched: 1, revoked: 1 },
			);
		}),
	);
	return { bodies: () => bodies };
}

function renderPage(who: Viewer = adminViewer(), searchParams = '') {
	const user = userEvent.setup();
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const view = renderWithProviders(<AdminApiKeysPage />, {
		preloadedState: signedInState(who),
		searchParams,
		onUrlUpdate,
	});
	const lastUrl = () => onUrlUpdate.mock.lastCall?.[0].searchParams.toString();
	return { user, lastUrl, ...view };
}

const table = () =>
	screen.findByRole('table', { name: 'API keys of every account' });

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe('AdminApiKeysPage: access', () => {
	it('WHEN a USER opens the page THEN the access copy shows, nothing is asked of the API and no revoke is offered', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const revoke = answerRevoke();

		renderPage(viewer({ role: 'USER' }));
		await settle();

		expect(screen.getByRole('alert')).toHaveTextContent(ACCESS_COPY);
		expect(list.queries()).toHaveLength(0);
		expect(revoke.bodies()).toHaveLength(0);
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
		expect(
			screen.queryByRole('button', { name: /Revoke/ }),
		).not.toBeInTheDocument();
		expect(screen.queryByRole('search')).not.toBeInTheDocument();
	});

	it('WHEN the API refuses the list with 403 although the token says ADMIN THEN the title and the access copy show, and no description, data or revoke', async () => {
		server.use(
			http.get(LIST_URL, () =>
				fail(HTTP_STATUS_CODES.FORBIDDEN, 'FORBIDDEN', 'Forbidden'),
			),
		);

		renderPage();

		expect(await screen.findByRole('alert')).toHaveTextContent(ACCESS_COPY);
		expect(
			screen.getByRole('heading', { level: 1, name: 'All API keys' }),
		).toBeInTheDocument();
		expect(screen.queryByText(DESCRIPTION)).not.toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
		expect(
			screen.queryByRole('button', { name: /Revoke/ }),
		).not.toBeInTheDocument();
	});
});

describe('AdminApiKeysPage: the list', () => {
	it('WHEN keys are listed THEN each row leads with its owner in ink, and its times read muted', async () => {
		answerList([{ items: [BOB_KEY], nextCursor: null }]);

		renderPage();

		const cells = within(
			within(await table()).getAllByRole('row')[1],
		).getAllByRole('cell');
		expect(cells[0]).toHaveTextContent('bob@example.com');
		expect(cells[0]).toHaveClass('font-medium', 'text-foreground');
		expect(cells[1]).not.toHaveClass('font-medium');
		expect(cells[4].firstElementChild).toHaveClass('text-muted-foreground');
		expect(cells[5].firstElementChild).toHaveClass('text-muted-foreground');
	});

	it('WHEN the list shows THEN the filters, the bulk revoke and the keys share one panel', async () => {
		answerList([{ items: [BOB_KEY], nextCursor: null }]);

		renderPage();

		const panel = (await table()).closest('[data-slot="panel"]');
		expect(panel).toContainElement(
			screen.getByRole('group', { name: 'Filters' }),
		);
		expect(panel).toContainElement(
			screen.getByRole('region', { name: 'Revoke in bulk' }),
		);
	});

	it("WHEN a listed key is off on its owner's plan THEN its row says so, with no upgrade link, since the plan is not the admin's", async () => {
		answerList([
			{
				items: [
					adminApiKey({
						name: 'Bob spare',
						owner: BOB,
						disabledAt: '2026-12-10T09:00:00.000Z',
					}),
				],
				nextCursor: null,
			},
		]);

		renderPage();

		const rows = within(await table()).getAllByRole('row');
		expect(rows[1]).toHaveTextContent('Bob spare');
		expect(rows[1]).toHaveTextContent('Off on your plan');
		expect(rows[1]).not.toHaveTextContent('Active');
		expect(within(rows[1]).queryByRole('link')).not.toBeInTheDocument();
	});

	it('WHEN an admin opens the page THEN the title and description show, every account’s keys are listed with their owner, and the query string is empty', async () => {
		const list = answerList([
			{ items: [BOB_KEY, ALICE_KEY], nextCursor: null },
		]);

		renderPage();

		const rows = within(await table()).getAllByRole('row');
		expect(rows).toHaveLength(3);
		expect(rows[1]).toHaveTextContent('bob@example.com');
		expect(rows[1]).toHaveTextContent('Bob sync');
		expect(rows[1]).toHaveTextContent('Active');
		expect(rows[2]).toHaveTextContent('alice@example.com');
		expect(rows[2]).toHaveTextContent('Revoked');
		expect(list.queries()).toStrictEqual(['']);
		expect(
			screen.getByRole('heading', { level: 1, name: 'All API keys' }),
		).toBeInTheDocument();
		expect(screen.getByText(DESCRIPTION)).toBeInTheDocument();
	});

	it('WHEN the URL holds an email and a status THEN both are sent, the email lower-cased', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);

		renderPage(adminViewer(), '?email=Bob@Example.com&status=revoked');

		await table();
		expect(list.queries()).toStrictEqual([
			'email=bob%40example.com&status=revoked',
		]);
	});

	it('WHEN Load more is pressed THEN the next page keeps the filter and adds its rows', async () => {
		const list = answerList([
			{ items: [BOB_KEY], nextCursor: 'cursor-2' },
			{ items: [ALICE_KEY], nextCursor: null },
		]);
		const { user } = renderPage(adminViewer(), '?status=active');

		await table();
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(() =>
			expect(
				within(screen.getByRole('table')).getAllByRole('row'),
			).toHaveLength(3),
		);
		expect(list.queries()).toStrictEqual([
			'status=active',
			'status=active&cursor=cursor-2',
		]);
		expect(
			screen.queryByRole('button', { name: 'Load more' }),
		).not.toBeInTheDocument();
	});

	it('WHEN Load more brings the last page THEN it goes and focus moves to the table, whose rows hold no control, not to the page', async () => {
		answerList([
			{ items: [BOB_KEY], nextCursor: 'cursor-2' },
			{
				items: [{ ...ALICE_KEY, lastUsedAt: '2026-12-01T08:00:00.000Z' }],
				nextCursor: null,
			},
		]);
		const { user } = renderPage();

		const keys = await table();
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Load more' }),
			).not.toBeInTheDocument(),
		);
		await waitFor(() =>
			expect(
				screen.getByRole('region', { name: 'API keys of every account' }),
			).toHaveFocus(),
		);
		expect(
			screen.getByRole('region', { name: 'API keys of every account' }),
		).toContainElement(keys);
	});

	it('WHEN Load more is pressed while the list is asked again THEN the next page is asked once that answer is in', async () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const queries: string[] = [];
		server.use(
			http.get(LIST_URL, async ({ request }) => {
				const query = new URL(request.url).searchParams;
				queries.push(query.toString());
				if (query.has('cursor')) return ok(page([ALICE_KEY], null));
				if (queries.length > 1) await held;
				return ok(page([BOB_KEY], 'cursor-2'));
			}),
		);
		const { user, store } = renderPage();
		await table();

		act(() => {
			store.dispatch(
				apiKeyApi.util.invalidateTags([{ type: 'ApiKey', id: 'ADMIN_LIST' }]),
			);
		});
		await waitFor(() => expect(queries).toHaveLength(2));
		const loadMore = screen.getByRole('button', { name: 'Load more' });
		await waitFor(() => expect(loadMore).toHaveAttribute('aria-busy', 'true'));
		await user.click(loadMore);
		expect(queries).toStrictEqual(['', '']);
		release();

		await waitFor(() =>
			expect(
				within(screen.getByRole('table')).getAllByRole('row'),
			).toHaveLength(3),
		);
		expect(queries).toStrictEqual(['', '', 'cursor=cursor-2']);
	});

	it('WHEN no account has a key THEN the empty state says so', async () => {
		answerList();

		renderPage();

		expect(await screen.findByText('No API keys yet')).toBeInTheDocument();
		expect(
			screen.getByText('No account has made an API key.'),
		).toBeInTheDocument();
	});

	it('WHEN filters match nothing THEN the no-match state offers to clear them, which empties the URL', async () => {
		answerList();
		const { user, lastUrl } = renderPage(
			adminViewer(),
			'?email=bob@example.com',
		);

		expect(
			await screen.findByText('No keys match these filters'),
		).toBeInTheDocument();
		await user.click(
			within(
				screen
					.getByText('No keys match these filters')
					.closest('[data-slot="empty-state"]') as HTMLElement,
			).getByRole('button', { name: 'Clear filters' }),
		);

		await waitFor(() => expect(lastUrl()).toBe(''));
	});

	it('WHEN the list fails THEN the error shows its reference and Retry asks again', async () => {
		let calls = 0;
		server.use(
			http.get(LIST_URL, () => {
				calls += 1;
				return calls === 1
					? fail(
							HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
							'INTERNAL_ERROR',
							'Internal server error',
						)
					: ok(page([BOB_KEY]));
			}),
		);
		const { user } = renderPage();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Something went wrong. Please try again.');
		expect(alert).toHaveTextContent(`Reference: ${TEST_REQUEST_ID}`);
		await user.click(within(alert).getByRole('button', { name: 'Retry' }));

		await table();
		expect(calls).toBe(2);
	});

	it('WHEN the list answers 429 with Retry-After THEN the wait counts down and Retry does nothing until it ends (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		let calls = 0;
		server.use(
			http.get(LIST_URL, () => {
				calls += 1;
				return fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '30' },
				});
			}),
		);
		renderPage();

		const alert = await screen.findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(retry);
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(30_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(calls).toBe(1);
	});
});

describe('AdminApiKeysPage: the status filter', () => {
	it('WHEN the Status filter opens THEN it offers Any status and every key status, named as the rows name them, and a pick goes into the URL', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const { user, lastUrl } = renderPage();
		await table();

		await user.click(screen.getByRole('combobox', { name: 'Status' }));
		const listbox = await screen.findByRole('listbox');
		expect(
			within(listbox)
				.getAllByRole('option')
				.map((option) => option.textContent),
		).toStrictEqual(['Any status', 'Active', 'Revoked']);
		await user.click(within(listbox).getByRole('option', { name: 'Revoked' }));

		await waitFor(() => expect(lastUrl()).toBe('status=revoked'));
		await waitFor(() =>
			expect(list.queries()).toStrictEqual(['', 'status=revoked']),
		);
	});
});

describe('AdminApiKeysPage: the email filter', () => {
	it('WHEN a whole address is applied THEN it goes into the URL, the list asks for that owner only and its result is read out', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const { user, lastUrl } = renderPage();
		await table();

		await user.type(screen.getByLabelText('Owner email'), ' Bob@Example.com ');
		await user.click(screen.getByRole('button', { name: 'Filter' }));

		await waitFor(() => expect(lastUrl()).toBe('email=bob%40example.com'));
		await waitFor(() =>
			expect(list.queries()).toStrictEqual(['', 'email=bob%40example.com']),
		);
		expect(
			screen.getByRole('button', {
				name: 'Revoke the keys of bob@example.com…',
			}),
		).toBeInTheDocument();
		expect(await screen.findByText('1 key shown.')).toHaveAttribute(
			'role',
			'status',
		);
	});

	it('WHEN a partial address is applied THEN it is refused under the field and nothing changes', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
		const user = userEvent.setup();
		renderWithProviders(<AdminApiKeysPage />, {
			preloadedState: signedInState(adminViewer()),
			onUrlUpdate,
		});
		await table();

		await user.type(screen.getByLabelText('Owner email'), 'bob@{Enter}');

		expect(
			await screen.findByText('Enter a valid email address.'),
		).toBeInTheDocument();
		expect(screen.getByLabelText('Owner email')).toHaveAttribute(
			'aria-invalid',
			'true',
		);
		expect(onUrlUpdate).not.toHaveBeenCalled();
		expect(list.queries()).toStrictEqual(['']);
		expect(
			screen.getByRole('button', { name: "Revoke every account's keys…" }),
		).toBeInTheDocument();
	});

	it('WHEN a partial address is refused THEN the hint and the error sit with the email field, apart from the Status filter, so a wrapped row keeps them under the field', async () => {
		answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const { user } = renderPage();
		await table();

		await user.type(screen.getByLabelText('Owner email'), 'bob@{Enter}');

		const error = await screen.findByText('Enter a valid email address.');
		const hint = screen.getByText(
			'The whole address: an exact match, not a search.',
		);
		const emailBlock = hint.parentElement;
		expect(emailBlock).toContainElement(screen.getByLabelText('Owner email'));
		expect(emailBlock).toContainElement(error);
		expect(emailBlock).not.toContainElement(
			screen.getByRole('combobox', { name: 'Status' }),
		);
	});

	it('WHEN the URL holds an address that isn’t valid THEN no list is asked for, the field and a state say why, and no revoke is offered', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const revoke = answerRevoke();

		renderPage(adminViewer(), '?email=bob&status=active');

		expect(
			await screen.findByText('The email filter needs a whole address'),
		).toBeInTheDocument();
		expect(
			screen.getByText(
				'No keys are listed until the owner email above is a whole, valid address. Fix it, or clear the filters.',
			),
		).toBeInTheDocument();
		await settle();
		expect(list.queries()).toHaveLength(0);
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
		expect(screen.queryByText('Bob sync')).not.toBeInTheDocument();
		expect(screen.getByLabelText('Owner email')).toHaveValue('bob');
		expect(
			screen.getByText('Enter a valid email address.'),
		).toBeInTheDocument();
		expect(
			screen.getByText(
				'The email filter isn’t a valid address. Fix it or clear it to revoke keys.',
			),
		).toBeInTheDocument();
		expect(
			screen.queryByRole('button', { name: /^Revoke/ }),
		).not.toBeInTheDocument();
		expect(revoke.bodies()).toHaveLength(0);
	});

	it('WHEN the invalid address is fixed THEN the list is asked for with it, and the revoke is for that account', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const { user, lastUrl } = renderPage(adminViewer(), '?email=bob');
		const field = await screen.findByLabelText('Owner email');

		await user.clear(field);
		await user.type(field, 'bob@example.com{Enter}');

		await table();
		expect(lastUrl()).toBe('email=bob%40example.com');
		expect(list.queries()).toStrictEqual(['email=bob%40example.com']);
		expect(
			screen.queryByText('The email filter needs a whole address'),
		).not.toBeInTheDocument();
		expect(
			screen.getByRole('button', {
				name: 'Revoke the keys of bob@example.com…',
			}),
		).toBeInTheDocument();
	});

	it('WHEN Clear filters is pressed in the invalid-address state THEN every account’s keys are asked for', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const { user, lastUrl } = renderPage(adminViewer(), '?email=bob');
		await screen.findByText('The email filter needs a whole address');

		const clearButtons = screen.getAllByRole('button', {
			name: 'Clear filters',
		});
		expect(clearButtons).toHaveLength(2);
		await user.click(clearButtons[1]);

		await table();
		expect(lastUrl()).toBe('');
		expect(list.queries()).toStrictEqual(['']);
		expect(screen.getByLabelText('Owner email')).toHaveValue('');
	});

	it('WHEN an address is applied with Enter THEN the field keeps focus and shows it as sent', async () => {
		answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const { user, lastUrl } = renderPage();
		await table();
		const field = screen.getByLabelText('Owner email');

		await user.type(field, 'Bob@Example.com{Enter}');

		await waitFor(() => expect(lastUrl()).toBe('email=bob%40example.com'));
		expect(screen.getByLabelText('Owner email')).toHaveFocus();
		expect(screen.getByLabelText('Owner email')).toHaveValue('bob@example.com');
	});

	it('WHEN Clear filters is pressed THEN the email field empties and the revoke is for every account again', async () => {
		answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const { user, lastUrl } = renderPage(
			adminViewer(),
			'?email=bob@example.com&status=active',
		);
		await table();

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		await waitFor(() => expect(lastUrl()).toBe(''));
		expect(screen.getByLabelText('Owner email')).toHaveValue('');
		expect(
			screen.getByRole('button', { name: "Revoke every account's keys…" }),
		).toBeInTheDocument();
	});
});

describe('AdminApiKeysPage: bulk revoke', () => {
	it('WHEN the list is filtered by email THEN the bulk revoke dry-runs and revokes that email, and the list refetches after', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const revoke = answerRevoke();
		const { user } = renderPage(adminViewer(), '?email=bob@example.com');
		await table();

		await user.click(
			screen.getByRole('button', {
				name: 'Revoke the keys of bob@example.com…',
			}),
		);
		const dialog = await screen.findByRole('dialog', { name: 'Revoke 1 key?' });
		await user.click(
			within(dialog).getByRole('button', { name: 'Revoke 1 key' }),
		);

		expect(
			await screen.findByText('Revoked 1 key of bob@example.com.'),
		).toBeInTheDocument();
		expect(revoke.bodies()).toStrictEqual([
			{ email: 'bob@example.com', dryRun: true },
			{ email: 'bob@example.com', dryRun: false },
		]);
		await waitFor(() => expect(list.queries()).toHaveLength(2));
	});

	it('WHEN the answer to the revoke is lost THEN the list refetches and the dialog says the outcome is unknown', async () => {
		const list = answerList([{ items: [BOB_KEY], nextCursor: null }]);
		const bodies: unknown[] = [];
		server.use(
			http.post(REVOKE_URL, async ({ request }) => {
				const body = (await request.json()) as { dryRun: boolean };
				bodies.push(body);
				return body.dryRun
					? ok({ matched: 1, revoked: 0 })
					: HttpResponse.error();
			}),
		);
		const { user } = renderPage(adminViewer(), '?email=bob@example.com');
		await table();

		await user.click(
			screen.getByRole('button', {
				name: 'Revoke the keys of bob@example.com…',
			}),
		);
		const dialog = await screen.findByRole('dialog', { name: 'Revoke 1 key?' });
		await user.click(
			within(dialog).getByRole('button', { name: 'Revoke 1 key' }),
		);

		expect(await within(dialog).findByRole('alert')).toHaveTextContent(
			"It isn't known whether these keys were revoked: Relay's answer didn't come through.",
		);
		await waitFor(() => expect(list.queries()).toHaveLength(2));
		expect(list.queries()[1]).toBe('email=bob%40example.com');
		expect(bodies).toHaveLength(2);
	});

	it('WHEN no email filter is set THEN the bulk revoke is for every account and asks for the typed phrase', async () => {
		answerList([{ items: [BOB_KEY, ALICE_KEY], nextCursor: null }]);
		const revoke = answerRevoke();
		const { user } = renderPage();
		await table();

		expect(
			screen.getByText(
				'With no email filter, this revokes the active keys of every account. Set an email above to revoke one account’s keys only.',
			),
		).toBeInTheDocument();
		await user.click(
			screen.getByRole('button', { name: "Revoke every account's keys…" }),
		);
		const dialog = await screen.findByRole('dialog');

		expect(
			within(dialog).getByLabelText('Type “revoke every key” to confirm'),
		).toBeInTheDocument();
		expect(
			within(dialog).getByRole('button', { name: 'Revoke 1 key' }),
		).toHaveAttribute('aria-disabled', 'false');
		expect(revoke.bodies()).toStrictEqual([{ dryRun: true }]);
	});
});
