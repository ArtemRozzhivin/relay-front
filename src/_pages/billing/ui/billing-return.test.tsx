import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { http } from 'msw';
import {
	NuqsTestingAdapter,
	type OnUrlUpdateFunction,
} from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type AppStore, makeStore } from '@/app/store';

import type { Billing } from '@/entities/billing';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import { toast } from '@/shared/ui';

import { BILLING_STATES } from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { type Answer, inSequence } from '@/__tests__/sequence';
import { signedInState } from '@/__tests__/test-utils';

import { BillingPage } from './billing';

const ALREADY_SUBSCRIBED_STUB = 'Upgrade (refused: already subscribed)';

vi.mock('@/features/upgrade-plan', () => ({
	UpgradePlan: ({
		onAlreadySubscribed,
	}: {
		onAlreadySubscribed: () => void;
	}) => (
		<button type="button" onClick={onAlreadySubscribed}>
			{ALREADY_SUBSCRIBED_STUB}
		</button>
	),
}));

const BILLING_URL = `${apiUrl}${API_ROUTES.BILLING.GET}`;

const UPGRADING = 'Payment received — upgrading…';
const UPGRADE_SLOW =
	'Your upgrade is taking longer than usual; refresh in a minute.';
const UPGRADED = "You're on Pro now.";
const NO_CHARGE = 'No charge was made.';

const FREE = BILLING_STATES.freeNeverSubscribed;
const PRO = BILLING_STATES.proRenewing;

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

function spyOnToasts() {
	return {
		success: vi.spyOn(toast, 'success'),
		info: vi.spyOn(toast, 'info'),
		error: vi.spyOn(toast, 'error'),
	};
}

// Not renderWithProviders: its adapter re-renders after mount and resets nuqs's queue, dropping this update.
function renderPage(
	searchParams: string,
	{
		strict = false,
		store = makeStore(signedInState()),
	}: { strict?: boolean; store?: AppStore } = {},
) {
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const wrapper = ({ children }: { children: ReactNode }) => (
		<NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
			<Provider store={store}>{children}</Provider>
		</NuqsTestingAdapter>
	);
	const view = render(<BillingPage />, { wrapper, reactStrictMode: strict });
	return { ...view, store, onUrlUpdate };
}

function addressAfter(
	onUrlUpdate: ReturnType<typeof vi.fn<OnUrlUpdateFunction>>,
) {
	const update = onUrlUpdate.mock.calls.at(-1)?.[0];
	if (update === undefined) throw new Error('the address was never updated');
	return update;
}

// Inside act, so the answers' re-renders are flushed; the DOM updates only once it returns.
async function waitUntil(check: () => void): Promise<void> {
	await act(async () => {
		await vi.waitFor(check);
	});
}

async function advance(ms: number): Promise<void> {
	await act(async () => {
		await vi.advanceTimersByTimeAsync(ms);
	});
}

const planCard = (name: string) => screen.queryByRole('region', { name });

const shownPlan = (name: string) => () => expect(planCard(name)).not.toBeNull();

const onCard = (text: string): HTMLElement => {
	const card = screen.getByRole('region', { name: /plan$/ });
	return within(card).getByText(text);
};

const statusWith = (text: string): HTMLElement =>
	screen.getByText(text, { selector: '[role="status"]' });

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});

afterEach(() => {
	// Unmounted while the timers are still fake, so the page clears the ones it set.
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('BillingPage, coming back from Stripe', () => {
	describe('the address', () => {
		it.each([
			['?checkout=success', ''],
			['?checkout=cancelled', ''],
			['?portal=closed', ''],
			['?checkout=success&from=email', '?from=email'],
			['?tab=usage&portal=closed', '?tab=usage'],
		])(
			'WHEN the page opens at %s THEN the address is replaced, with no history entry, by "%s": the rest stay',
			async (arrival, rest) => {
				serveBilling(answer(PRO));
				const { onUrlUpdate } = renderPage(arrival);

				await waitUntil(() => expect(onUrlUpdate).toHaveBeenCalled());

				const { queryString, options } = addressAfter(onUrlUpdate);
				expect(queryString).toBe(rest);
				expect(options.history).toBe('replace');
			},
		);

		it.each([
			'?checkout=paid',
			'?checkout=SUCCESS',
			'?portal=open',
			'?checkout=',
		])(
			'WHEN the page opens at an unknown %s THEN it is removed and ignored: no toast, no polling',
			async (arrival) => {
				const toasts = spyOnToasts();
				const billingCalls = serveBilling(answer(FREE));
				const { onUrlUpdate } = renderPage(arrival);

				await waitUntil(shownPlan('Free plan'));
				await waitUntil(() => expect(onUrlUpdate).toHaveBeenCalled());
				await advance(10_000);

				expect(addressAfter(onUrlUpdate).queryString).toBe('');
				expect(toasts.success).not.toHaveBeenCalled();
				expect(toasts.info).not.toHaveBeenCalled();
				expect(screen.queryByText(UPGRADING)).not.toBeInTheDocument();
				expect(billingCalls.calls()).toBe(1);
			},
		);

		it('WHEN the page opens with no Stripe parameter THEN the address is left alone', async () => {
			serveBilling(answer(FREE));
			const { onUrlUpdate } = renderPage('?from=email');

			await waitUntil(shownPlan('Free plan'));
			await advance(1_000);

			expect(onUrlUpdate).not.toHaveBeenCalled();
		});
	});

	describe('?checkout=success', () => {
		it('WHEN GET /billing already reads Pro THEN "You\'re on Pro now." shows once and nothing is polled', async () => {
			const toasts = spyOnToasts();
			const billingCalls = serveBilling(answer(PRO));
			renderPage('?checkout=success');

			await waitUntil(shownPlan('Pro plan'));
			await advance(10_000);

			expect(toasts.success).toHaveBeenCalledExactlyOnceWith(UPGRADED);
			expect(billingCalls.calls()).toBe(1);
			expect(screen.queryByText(UPGRADING)).not.toBeInTheDocument();
		});

		it('WHEN GET /billing reads Free THEN the card says "Payment received — upgrading…", read out politely, and GET /billing is asked every 2 s until Pro, then one toast', async () => {
			const toasts = spyOnToasts();
			const live = watchLiveRegions();
			const billingCalls = serveBilling(
				answer(FREE),
				answer(FREE),
				answer(PRO),
			);
			renderPage('?checkout=success');

			await waitUntil(shownPlan('Free plan'));
			expect(onCard(UPGRADING)).toBeVisible();
			live.expectReadOut(statusWith(UPGRADING), UPGRADING);
			expect(statusWith(UPGRADING)).toHaveAttribute('aria-live', 'polite');
			expect(billingCalls.calls()).toBe(1);

			await advance(1_500);
			expect(billingCalls.calls()).toBe(1);
			await advance(500);
			await waitUntil(() => expect(billingCalls.calls()).toBe(2));
			expect(toasts.success).not.toHaveBeenCalled();

			await advance(2_000);
			await waitUntil(shownPlan('Pro plan'));

			expect(toasts.success).toHaveBeenCalledExactlyOnceWith(UPGRADED);
			expect(screen.queryByText(UPGRADING)).not.toBeInTheDocument();
			expect(billingCalls.calls()).toBe(3);

			await advance(10_000);
			expect(billingCalls.calls()).toBe(3);
			expect(toasts.success).toHaveBeenCalledTimes(1);
		});

		it('WHEN a poll fails THEN polling goes on, and Pro still ends it', async () => {
			const toasts = spyOnToasts();
			const billingCalls = serveBilling(
				answer(FREE),
				serverError,
				answer(FREE),
				answer(PRO),
			);
			renderPage('?checkout=success');
			await waitUntil(shownPlan('Free plan'));

			await advance(2_000);
			await waitUntil(() => expect(billingCalls.calls()).toBe(2));
			await advance(2_000);
			await waitUntil(() => expect(billingCalls.calls()).toBe(3));
			await advance(2_000);

			await waitUntil(shownPlan('Pro plan'));
			expect(toasts.success).toHaveBeenCalledExactlyOnceWith(UPGRADED);
		});

		it('WHEN the plan still reads Free after 30 s THEN polling stops and "taking longer than usual" stays on the card, read out politely', async () => {
			const toasts = spyOnToasts();
			const live = watchLiveRegions();
			const billingCalls = serveBilling(answer(FREE));
			renderPage('?checkout=success');
			await waitUntil(shownPlan('Free plan'));

			await advance(29_000);
			expect(screen.queryByText(UPGRADE_SLOW)).not.toBeInTheDocument();
			expect(billingCalls.calls()).toBeGreaterThanOrEqual(14);

			await advance(1_000);
			await waitUntil(() =>
				expect(statusWith(UPGRADE_SLOW)).toBeInTheDocument(),
			);
			const polled = billingCalls.calls();
			expect(onCard(UPGRADE_SLOW)).toBeVisible();
			expect(screen.queryByText(UPGRADING)).not.toBeInTheDocument();
			live.expectReadOut(statusWith(UPGRADE_SLOW), UPGRADE_SLOW);

			await advance(20_000);
			expect(billingCalls.calls()).toBe(polled);
			expect(toasts.success).not.toHaveBeenCalled();
		});

		it('WHEN GET /billing fails on arrival THEN nothing polls until Retry reads the plan; Free then starts the upgrade', async () => {
			const billingCalls = serveBilling(serverError, answer(FREE), answer(PRO));
			renderPage('?checkout=success');
			await waitUntil(() => expect(screen.getByRole('alert')).toBeVisible());

			await advance(10_000);
			expect(billingCalls.calls()).toBe(1);

			act(() => {
				within(screen.getByRole('alert'))
					.getByRole('button', { name: 'Retry' })
					.click();
			});
			await waitUntil(() => expect(onCard(UPGRADING)).toBeVisible());

			await advance(2_000);
			await waitUntil(shownPlan('Pro plan'));
		});

		it('WHEN the page leaves while upgrading THEN polling stops', async () => {
			const billingCalls = serveBilling(answer(FREE));
			const { unmount } = renderPage('?checkout=success');
			await waitUntil(() => expect(onCard(UPGRADING)).toBeVisible());

			unmount();
			const polled = billingCalls.calls();
			await advance(30_000);

			expect(billingCalls.calls()).toBe(polled);
		});

		it('WHEN the page re-renders or mounts again after the upgrade THEN no second toast and no second poll', async () => {
			const toasts = spyOnToasts();
			const billingCalls = serveBilling(answer(FREE), answer(PRO));
			const { rerender, unmount, store, onUrlUpdate } =
				renderPage('?checkout=success');
			await waitUntil(shownPlan('Free plan'));
			await advance(2_000);
			await waitUntil(shownPlan('Pro plan'));

			rerender(<BillingPage />);
			await advance(1_000);
			unmount();
			renderPage(addressAfter(onUrlUpdate).queryString, { store });
			await waitUntil(() => expect(billingCalls.calls()).toBe(3));
			await advance(10_000);

			expect(toasts.success).toHaveBeenCalledTimes(1);
			expect(billingCalls.calls()).toBe(3);
		});

		it('WHEN the page mounts again while upgrading THEN the removed parameter starts no new poll', async () => {
			const billingCalls = serveBilling(answer(FREE));
			const { unmount, store, onUrlUpdate } = renderPage('?checkout=success');
			await waitUntil(() => expect(onCard(UPGRADING)).toBeVisible());

			unmount();
			renderPage(addressAfter(onUrlUpdate).queryString, { store });
			await waitUntil(shownPlan('Free plan'));
			await waitUntil(() => expect(billingCalls.calls()).toBe(2));
			await advance(10_000);

			expect(billingCalls.calls()).toBe(2);
			expect(screen.queryByText(UPGRADING)).not.toBeInTheDocument();
		});

		it('WHEN rendered in Strict Mode and Pro is already read THEN still exactly one toast', async () => {
			const toasts = spyOnToasts();
			serveBilling(answer(PRO));
			renderPage('?checkout=success', { strict: true });

			await waitUntil(shownPlan('Pro plan'));
			await advance(10_000);

			expect(toasts.success).toHaveBeenCalledExactlyOnceWith(UPGRADED);
		});
	});

	describe('?checkout=cancelled', () => {
		it.each([false, true])(
			'WHEN the page opens (Strict Mode: %s) THEN "No charge was made." shows once, whatever the plan, and nothing polls',
			async (strict) => {
				const toasts = spyOnToasts();
				const billingCalls = serveBilling(answer(FREE));
				const { rerender } = renderPage('?checkout=cancelled', { strict });

				await waitUntil(shownPlan('Free plan'));
				rerender(<BillingPage />);
				await advance(10_000);

				expect(toasts.info).toHaveBeenCalledExactlyOnceWith(NO_CHARGE);
				expect(toasts.success).not.toHaveBeenCalled();
				expect(billingCalls.calls()).toBe(1);
			},
		);

		it('WHEN the page mounts again THEN the toast does not repeat', async () => {
			const toasts = spyOnToasts();
			serveBilling(answer(PRO));
			const { unmount, store, onUrlUpdate } = renderPage('?checkout=cancelled');
			await waitUntil(shownPlan('Pro plan'));
			await waitUntil(() => expect(onUrlUpdate).toHaveBeenCalled());

			unmount();
			renderPage(addressAfter(onUrlUpdate).queryString, { store });
			await waitUntil(shownPlan('Pro plan'));
			await advance(1_000);

			expect(toasts.info).toHaveBeenCalledTimes(1);
		});
	});

	describe('?portal=closed', () => {
		it('WHEN the page opens THEN the mount reads the new state, with no toast and no poll', async () => {
			const toasts = spyOnToasts();
			const billingCalls = serveBilling(answer(BILLING_STATES.proCancelled));
			renderPage('?portal=closed');

			await waitUntil(shownPlan('Pro plan'));
			await advance(10_000);

			expect(
				screen.getByText('Pro until January 14, 2027, then Free'),
			).toBeVisible();
			expect(toasts.success).not.toHaveBeenCalled();
			expect(toasts.info).not.toHaveBeenCalled();
			expect(toasts.error).not.toHaveBeenCalled();
			expect(billingCalls.calls()).toBe(1);
		});
	});

	describe('Upgrade refused with 409 ALREADY_SUBSCRIBED', () => {
		it('WHEN UpgradePlan reports it THEN the page enters Upgrading as ?checkout=success does, and Pro ends it with the toast', async () => {
			const toasts = spyOnToasts();
			const live = watchLiveRegions();
			const billingCalls = serveBilling(
				answer(FREE),
				answer(FREE),
				answer(PRO),
			);
			renderPage('');
			await waitUntil(shownPlan('Free plan'));
			expect(screen.queryByText(UPGRADING)).not.toBeInTheDocument();

			act(() => {
				screen.getByRole('button', { name: ALREADY_SUBSCRIBED_STUB }).click();
			});

			expect(onCard(UPGRADING)).toBeVisible();
			live.expectReadOut(statusWith(UPGRADING), UPGRADING);
			expect(toasts.error).not.toHaveBeenCalled();

			await advance(2_000);
			await waitUntil(() => expect(billingCalls.calls()).toBe(2));
			await advance(2_000);
			await waitUntil(shownPlan('Pro plan'));

			expect(toasts.success).toHaveBeenCalledExactlyOnceWith(UPGRADED);
			await advance(10_000);
			expect(billingCalls.calls()).toBe(3);
		});

		it('WHEN it is reported again after the 30 s ran out THEN polling starts over', async () => {
			const billingCalls = serveBilling(answer(FREE));
			renderPage('?checkout=success');
			await waitUntil(shownPlan('Free plan'));
			await advance(30_000);
			await waitUntil(() => expect(onCard(UPGRADE_SLOW)).toBeVisible());
			const polled = billingCalls.calls();

			act(() => {
				screen.getByRole('button', { name: ALREADY_SUBSCRIBED_STUB }).click();
			});
			await advance(2_000);

			await waitUntil(() =>
				expect(billingCalls.calls()).toBeGreaterThan(polled),
			);
			expect(onCard(UPGRADING)).toBeVisible();
			expect(screen.queryByText(UPGRADE_SLOW)).not.toBeInTheDocument();
		});
	});
});
