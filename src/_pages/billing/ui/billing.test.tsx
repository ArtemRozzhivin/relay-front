import { act, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import type { Billing } from '@/entities/billing';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { settle } from '@/__tests__/async';
import {
	billing,
	BILLING_STATES,
	FREE_LIMITS,
	PRO_LIMITS,
	subscription,
} from '@/__tests__/fixtures';
import { type Answer, inSequence } from '@/__tests__/sequence';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { BillingPage } from './billing';

const BILLING_URL = `${apiUrl}${API_ROUTES.BILLING.GET}`;

const UPGRADE = 'Upgrade to Pro — $19/month';
const MANAGE = 'Manage billing';
const BILLING_OFF = 'Billing is off on this server.';
const PAST_DUE = 'Your last payment failed; Stripe is retrying.';
const TEST_MODE_NOTE =
	'No real money moves: pay with the card 4242 4242 4242 4242, any future date and any CVC.';
const DATE_LINE = /Renews on|until/;
const MANAGE_NOTE =
	"Change your card, see invoices or cancel on Stripe's billing page.";

const answer =
	(state: Billing): Answer =>
	() =>
		ok(state);

const serverError: Answer = () =>
	fail(500, 'INTERNAL_ERROR', 'Internal server error');

function serveBilling(...answers: Answer[]): { calls: () => number } {
	const next = inSequence(answers);
	let calls = 0;
	server.use(
		http.get(BILLING_URL, () => {
			calls += 1;
			return next()();
		}),
	);
	return { calls: () => calls };
}

function renderPage() {
	return renderWithProviders(<BillingPage />, {
		preloadedState: signedInState(),
	});
}

const planCard = (name: string) => screen.getByRole('region', { name });

async function loaded(name: string): Promise<HTMLElement> {
	return screen.findByRole('region', { name });
}

const meter = (name: string): HTMLElement => {
	const bar = screen.getByRole('progressbar', { name });
	if (bar.parentElement === null) throw new Error(`${name} has no meter`);
	return bar.parentElement;
};

const restoreFromBackForwardCache = (): void => {
	act(() => {
		window.dispatchEvent(
			new PageTransitionEvent('pageshow', { persisted: true }),
		);
	});
};

describe('BillingPage', () => {
	describe('the plan card, read in the order of its rows', () => {
		it.each<{
			row: string;
			state: Billing;
			title: string;
			dateLine: string | null;
			notice: string | null;
			upgrade: boolean;
			manage: boolean;
		}>([
			{
				row: 'billing off',
				state: BILLING_STATES.off,
				title: 'Free plan',
				dateLine: null,
				notice: BILLING_OFF,
				upgrade: false,
				manage: false,
			},
			{
				row: 'billing off on Pro, with a subscription',
				state: billing({
					plan: 'PRO',
					billingEnabled: false,
					limits: PRO_LIMITS,
					subscription: subscription(),
				}),
				title: 'Pro plan',
				dateLine: null,
				notice: BILLING_OFF,
				upgrade: false,
				manage: false,
			},
			{
				row: 'Pro, past due',
				state: BILLING_STATES.proPastDue,
				title: 'Pro plan',
				dateLine: null,
				notice: PAST_DUE,
				upgrade: false,
				manage: true,
			},
			{
				row: 'Pro, past due and cancelled: past due wins',
				state: billing({
					plan: 'PRO',
					limits: PRO_LIMITS,
					subscription: subscription({
						status: 'past_due',
						cancelAtPeriodEnd: true,
					}),
				}),
				title: 'Pro plan',
				dateLine: null,
				notice: PAST_DUE,
				upgrade: false,
				manage: true,
			},
			{
				row: 'Pro, cancelled',
				state: BILLING_STATES.proCancelled,
				title: 'Pro plan',
				dateLine: 'Pro until January 14, 2027, then Free',
				notice: null,
				upgrade: false,
				manage: true,
			},
			{
				row: 'Pro, renewing',
				state: BILLING_STATES.proRenewing,
				title: 'Pro plan',
				dateLine: 'Renews on January 14, 2027',
				notice: null,
				upgrade: false,
				manage: true,
			},
			{
				row: 'Pro, trialing: reads as renewing',
				state: billing({
					plan: 'PRO',
					limits: PRO_LIMITS,
					subscription: subscription({ status: 'trialing' }),
				}),
				title: 'Pro plan',
				dateLine: 'Renews on January 14, 2027',
				notice: null,
				upgrade: false,
				manage: true,
			},
			{
				row: 'Pro, with no period end',
				state: billing({
					plan: 'PRO',
					limits: PRO_LIMITS,
					subscription: subscription({ currentPeriodEnd: null }),
				}),
				title: 'Pro plan',
				dateLine: null,
				notice: null,
				upgrade: false,
				manage: true,
			},
			{
				row: 'Free, never subscribed',
				state: BILLING_STATES.freeNeverSubscribed,
				title: 'Free plan',
				dateLine: null,
				notice: null,
				upgrade: true,
				manage: false,
			},
			{
				row: 'Free after Pro ended, its cancelAtPeriodEnd ignored',
				state: BILLING_STATES.freeAfterPro,
				title: 'Free plan',
				dateLine: null,
				notice: null,
				upgrade: true,
				manage: true,
			},
		])(
			'WHEN GET /billing reads $row THEN the card is "$title" with its line, notice and actions',
			async ({ state, title, dateLine, notice, upgrade, manage }) => {
				serveBilling(answer(state));
				renderPage();

				const card = await loaded(title);

				if (dateLine === null) {
					expect(within(card).queryByText(DATE_LINE)).not.toBeInTheDocument();
				} else {
					expect(within(card).getByText(dateLine)).toBeVisible();
				}
				for (const line of [BILLING_OFF, PAST_DUE]) {
					if (line === notice) {
						expect(within(card).getByText(line)).toBeVisible();
					} else {
						expect(within(card).queryByText(line)).not.toBeInTheDocument();
					}
				}
				expect(
					within(card).queryByRole('button', { name: UPGRADE }) !== null,
				).toBe(upgrade);
				expect(
					within(card).queryByRole('button', { name: MANAGE }) !== null,
				).toBe(manage);
			},
		);

		it('WHEN Upgrade is offered THEN the "Test mode" badge and the 4242 card sit beside it', async () => {
			serveBilling(answer(BILLING_STATES.freeNeverSubscribed));
			renderPage();

			const card = await loaded('Free plan');
			const upgrade = within(card).getByRole('button', { name: UPGRADE });
			const badge = within(card).getByText('Test mode');

			expect(upgrade.parentElement).toBe(badge.parentElement);
			expect(within(card).getByText(TEST_MODE_NOTE)).toBeVisible();
		});

		it('WHEN Upgrade is offered on a narrow card THEN the "Test mode" badge and Upgrade can wrap onto two lines', async () => {
			serveBilling(answer(BILLING_STATES.freeNeverSubscribed));
			renderPage();

			const card = await loaded('Free plan');
			const badge = within(card).getByText('Test mode');

			expect(badge.parentElement).toHaveClass('flex-wrap');
		});

		it('WHEN only Manage billing is offered THEN no "Test mode" badge shows', async () => {
			serveBilling(answer(BILLING_STATES.proRenewing));
			renderPage();

			const card = await loaded('Pro plan');

			expect(within(card).queryByText('Test mode')).not.toBeInTheDocument();
			expect(within(card).queryByText(TEST_MODE_NOTE)).not.toBeInTheDocument();
		});

		it("WHEN only Manage billing is offered THEN the card says what Stripe's billing page is for", async () => {
			serveBilling(answer(BILLING_STATES.proRenewing));
			renderPage();

			const card = await loaded('Pro plan');

			expect(within(card).getByText(MANAGE_NOTE)).toBeVisible();
		});

		it('WHEN Upgrade is offered THEN "Compare plans" sets the plan\'s own limits from GET /billing beside Pro\'s and its price', async () => {
			serveBilling(
				answer(
					billing({
						limits: { aiProductsPerMonth: 120, products: 600, apiKeys: 2 },
					}),
				),
			);
			renderPage();
			await loaded('Free plan');

			const compare = screen.getByRole('region', { name: 'Compare plans' });
			expect(
				within(compare)
					.getAllByRole('columnheader')
					.map((head) => head.textContent),
			).toStrictEqual(['Limit', 'FreeYour plan', 'Pro$19/month']);
			expect(
				within(compare)
					.getAllByRole('row')
					.slice(1)
					.map((row) =>
						within(row)
							.getAllByRole('cell')
							.map((cell) => cell.textContent),
					),
			).toStrictEqual([
				['120', '5,000'],
				['600', '5,000'],
				['2', '5'],
			]);
		});

		it('WHEN "Compare plans" shows THEN each limit names its row, so a column read alone says which limit each number is', async () => {
			serveBilling(answer(BILLING_STATES.freeNeverSubscribed));
			renderPage();
			await loaded('Free plan');

			const compare = screen.getByRole('region', { name: 'Compare plans' });
			expect(
				within(compare)
					.getAllByRole('rowheader')
					.map((head) => head.textContent),
			).toStrictEqual([
				'AI products a month',
				'Products in the store',
				'Active API keys',
			]);
		});

		it('WHEN "Compare plans" is wider than a narrow screen THEN its table is a named stop the keyboard can scroll', async () => {
			serveBilling(answer(BILLING_STATES.freeNeverSubscribed));
			renderPage();
			await loaded('Free plan');

			const table = screen.getByRole('table', { name: 'Plan limits' });
			const scrollRegion = screen.getByRole('region', { name: 'Plan limits' });
			expect(scrollRegion).toContainElement(table);
			expect(scrollRegion).toHaveAttribute('tabindex', '0');
		});

		it.each([
			{ row: 'Pro', state: BILLING_STATES.proRenewing, title: 'Pro plan' },
			{ row: 'billing off', state: BILLING_STATES.off, title: 'Free plan' },
		])(
			'WHEN no upgrade is offered ($row) THEN no comparison shows',
			async ({ state, title }) => {
				serveBilling(answer(state));
				renderPage();
				await loaded(title);

				expect(
					screen.queryByRole('region', { name: 'Compare plans' }),
				).not.toBeInTheDocument();
			},
		);

		it('WHEN billing is off THEN the page renders no button at all, so nothing can call checkout or the portal', async () => {
			serveBilling(
				answer(
					billing({
						billingEnabled: false,
						subscription: subscription(),
						usage: { ...BILLING_STATES.off.usage, aiProducts: 95 },
					}),
				),
			);
			renderPage();

			await loaded('Free plan');
			await act(settle);

			expect(screen.queryAllByRole('button')).toStrictEqual([]);
			expect(screen.queryAllByRole('link')).toStrictEqual([]);
			expect(
				within(meter('AI products this month')).getByText(
					'Upgrade to Pro for 5,000 a month.',
				),
			).toBeVisible();
		});
	});

	describe('the meters', () => {
		it('WHEN usage is under the limits THEN each meter reads "{used} of {limit}" from GET /billing, and the AI one says when it resets', async () => {
			serveBilling(answer(BILLING_STATES.proRenewing));
			renderPage();
			await loaded('Pro plan');

			expect(meter('AI products this month')).toHaveTextContent('12 of 5,000');
			expect(
				within(meter('AI products this month')).getByText(
					'Resets on January 1, 2027',
				),
			).toBeVisible();
			expect(meter('Products in the store')).toHaveTextContent('312 of 5,000');
			expect(meter('Active API keys')).toHaveTextContent('1 of 5');
		});

		it('WHEN usage is past a limit after a downgrade THEN that meter says it is over, with the true numbers and a full bar', async () => {
			serveBilling(
				answer(
					billing({
						usage: { ...BILLING_STATES.freeAfterPro.usage, products: 3000 },
					}),
				),
			);
			renderPage();
			await loaded('Free plan');

			expect(meter('Products in the store')).toHaveTextContent('3,000 of 500');
			expect(
				within(meter('Products in the store')).getByText(
					"Over the plan's limit",
				),
			).toBeVisible();
			expect(
				screen.getByRole('progressbar', { name: 'Products in the store' }),
			).toHaveAttribute('aria-valuenow', '500');
		});

		it('WHEN Free usage reaches 80 % of a limit THEN that meter names what Pro gives, from the Pro offer; under 80 % it does not', async () => {
			serveBilling(
				answer(
					billing({
						limits: FREE_LIMITS,
						usage: {
							aiProducts: 80,
							aiResetsAt: BILLING_STATES.freeNeverSubscribed.usage.aiResetsAt,
							products: 399,
							apiKeys: 1,
						},
					}),
				),
			);
			renderPage();
			await loaded('Free plan');

			expect(
				within(meter('AI products this month')).getByText(
					'Upgrade to Pro for 5,000 a month.',
				),
			).toBeVisible();
			expect(
				within(meter('Products in the store')).queryByText(/Upgrade to Pro/),
			).not.toBeInTheDocument();
			expect(
				within(meter('Active API keys')).getByText(
					'Upgrade to Pro for 5 API keys.',
				),
			).toBeVisible();
		});

		it('WHEN Free products reach 80 % THEN its hint shows, and a meter at 79 % has none', async () => {
			serveBilling(
				answer(
					billing({
						usage: {
							aiProducts: 79,
							aiResetsAt: BILLING_STATES.freeNeverSubscribed.usage.aiResetsAt,
							products: 400,
							apiKeys: 0,
						},
					}),
				),
			);
			renderPage();
			await loaded('Free plan');

			expect(
				within(meter('Products in the store')).getByText(
					'Upgrade to Pro for 5,000 products.',
				),
			).toBeVisible();
			expect(
				within(meter('AI products this month')).queryByText(/Upgrade to Pro/),
			).not.toBeInTheDocument();
			expect(
				within(meter('Active API keys')).queryByText(/Upgrade to Pro/),
			).not.toBeInTheDocument();
		});

		it('WHEN Pro usage is at or past 80 % THEN no meter shows an upgrade hint', async () => {
			serveBilling(
				answer(
					billing({
						plan: 'PRO',
						limits: PRO_LIMITS,
						subscription: subscription(),
						usage: {
							aiProducts: 4500,
							aiResetsAt: BILLING_STATES.proRenewing.usage.aiResetsAt,
							products: 6000,
							apiKeys: 5,
						},
					}),
				),
			);
			renderPage();
			await loaded('Pro plan');

			expect(screen.queryByText(/Upgrade to Pro for/)).not.toBeInTheDocument();
		});
	});

	describe('loading and errors', () => {
		it('WHEN GET /billing has not answered THEN placeholders show and screen readers hear "Loading billing…"', async () => {
			serveBilling(answer(BILLING_STATES.freeNeverSubscribed));
			renderPage();

			const status = screen
				.getAllByRole('status')
				.find((element) => element.textContent === 'Loading billing…');
			expect(status).toBeDefined();
			expect(screen.queryByRole('region')).not.toBeInTheDocument();

			await loaded('Free plan');
		});

		it('WHEN GET /billing fails on load THEN the error shows with Retry and no plan card or action; Retry loads the page', async () => {
			const billingCalls = serveBilling(
				serverError,
				answer(BILLING_STATES.freeNeverSubscribed),
			);
			renderPage();

			const alert = await screen.findByRole('alert');
			expect(
				within(alert).getByText('Something went wrong. Please try again.'),
			).toBeVisible();
			expect(screen.queryByRole('region')).not.toBeInTheDocument();
			expect(
				screen.queryByRole('button', { name: UPGRADE }),
			).not.toBeInTheDocument();

			act(() => {
				within(alert).getByRole('button', { name: 'Retry' }).click();
			});

			await loaded('Free plan');
			expect(billingCalls.calls()).toBe(2);
			expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		});

		it('WHEN a refetch fails while the plan is shown THEN the plan stays, with the error above it', async () => {
			serveBilling(answer(BILLING_STATES.proRenewing), serverError);
			renderPage();
			await loaded('Pro plan');

			restoreFromBackForwardCache();

			const alert = await screen.findByRole('alert');
			expect(planCard('Pro plan')).toBeVisible();
			expect(
				alert.compareDocumentPosition(planCard('Pro plan')) &
					Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
		});
	});

	describe('the back/forward cache', () => {
		it('WHEN the page is restored from the back/forward cache THEN GET /billing is asked again and its answer shows', async () => {
			const billingCalls = serveBilling(
				answer(BILLING_STATES.freeNeverSubscribed),
				answer(BILLING_STATES.proRenewing),
			);
			renderPage();
			await loaded('Free plan');

			restoreFromBackForwardCache();

			await loaded('Pro plan');
			expect(billingCalls.calls()).toBe(2);
		});

		it('WHEN a pageshow is not a restore THEN GET /billing is not asked again', async () => {
			const billingCalls = serveBilling(
				answer(BILLING_STATES.freeNeverSubscribed),
			);
			renderPage();
			await loaded('Free plan');

			act(() => {
				window.dispatchEvent(
					new PageTransitionEvent('pageshow', { persisted: false }),
				);
			});
			await act(settle);

			expect(billingCalls.calls()).toBe(1);
		});

		it('WHEN the page unmounts THEN a later restore asks nothing', async () => {
			const billingCalls = serveBilling(
				answer(BILLING_STATES.freeNeverSubscribed),
			);
			const { unmount } = renderPage();
			await loaded('Free plan');

			unmount();
			restoreFromBackForwardCache();
			await act(settle);

			expect(billingCalls.calls()).toBe(1);
		});
	});

	describe('focus when an action leaves', () => {
		it.each<{ from: string; to: string; before: Billing; after: Billing }>([
			{
				from: 'Upgrade',
				to: 'billing off',
				before: BILLING_STATES.freeNeverSubscribed,
				after: BILLING_STATES.off,
			},
			{
				from: 'Manage billing',
				to: 'Free, never subscribed',
				before: BILLING_STATES.proRenewing,
				after: BILLING_STATES.freeNeverSubscribed,
			},
			{
				from: 'Manage billing',
				to: 'billing off',
				before: BILLING_STATES.freeAfterPro,
				after: BILLING_STATES.off,
			},
		])(
			'WHEN $from holds focus and the plan turns $to THEN focus moves to the plan card heading, not the body',
			async ({ from, before, after }) => {
				serveBilling(answer(before), answer(after));
				renderPage();
				const card = await loaded(
					before.plan === 'PRO' ? 'Pro plan' : 'Free plan',
				);
				const button = within(card).getByRole('button', {
					name: from === 'Upgrade' ? UPGRADE : MANAGE,
				});
				act(() => button.focus());

				restoreFromBackForwardCache();

				await waitFor(() => expect(button).not.toBeInTheDocument());
				await waitFor(() =>
					expect(
						screen.getByRole('heading', { level: 2, name: 'Free plan' }),
					).toHaveFocus(),
				);
			},
		);

		it('WHEN an action leaves while focus is elsewhere THEN focus is not moved', async () => {
			serveBilling(
				answer(BILLING_STATES.freeNeverSubscribed),
				answer(BILLING_STATES.off),
			);
			renderPage();
			await loaded('Free plan');

			restoreFromBackForwardCache();
			await waitFor(() =>
				expect(
					screen.queryByRole('button', { name: UPGRADE }),
				).not.toBeInTheDocument(),
			);
			await act(settle);

			expect(document.body).toHaveFocus();
		});

		it('WHEN the action that stays holds focus THEN it keeps it', async () => {
			serveBilling(
				answer(BILLING_STATES.freeAfterPro),
				answer(BILLING_STATES.proRenewing),
			);
			renderPage();
			const card = await loaded('Free plan');
			const manage = within(card).getByRole('button', { name: MANAGE });
			act(() => manage.focus());

			restoreFromBackForwardCache();
			await loaded('Pro plan');
			await act(settle);

			expect(manage).toHaveFocus();
		});
	});
});
