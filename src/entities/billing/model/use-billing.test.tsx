import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import {
	API_ERROR_CODES,
	API_ROUTES,
	HTTP_STATUS_CODES,
} from '@/shared/config';

import { BILLING_STATES, stripeLink } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { Billing } from './billing';
import { useGetBilling } from './use-get-billing';
import { useOpenPortal } from './use-open-portal';
import { useStartCheckout } from './use-start-checkout';

const GET_URL = `${apiUrl}${API_ROUTES.BILLING.GET}`;
const CHECKOUT_URL = `${apiUrl}${API_ROUTES.BILLING.CHECKOUT}`;
const PORTAL_URL = `${apiUrl}${API_ROUTES.BILLING.PORTAL}`;

const HANDLED = [
	API_ERROR_CODES.BILLING_DISABLED,
	API_ERROR_CODES.NO_SUBSCRIPTION,
	API_ERROR_CODES.TOO_MANY_REQUESTS,
];

function answerBilling(answers: readonly Billing[]): { calls: () => number } {
	let calls = 0;
	server.use(
		http.get(GET_URL, () => {
			const answer = answers[Math.min(calls, answers.length - 1)];
			calls += 1;
			return ok(answer);
		}),
	);
	return { calls: () => calls };
}

function renderBillingAndActions() {
	return renderHookWithProviders(() => ({
		billing: useGetBilling(),
		checkout: useStartCheckout({ handledCodes: HANDLED }),
		portal: useOpenPortal({ handledCodes: HANDLED }),
	}));
}

describe('useGetBilling', () => {
	it('WHEN GET /billing answers THEN the plan, limits and usage are returned as sent', async () => {
		answerBilling([BILLING_STATES.proRenewing]);

		const { result } = renderHookWithProviders(() => useGetBilling());

		await waitFor(() =>
			expect(result.current.billing).toStrictEqual(BILLING_STATES.proRenewing),
		);
		expect(result.current.error).toBeNull();
	});

	it('WHEN the hook mounts again THEN GET /billing is asked again, since usage moves elsewhere', async () => {
		const get = answerBilling([BILLING_STATES.freeNeverSubscribed]);

		const first = renderHookWithProviders(() => useGetBilling());
		await waitFor(() => expect(first.result.current.billing).toBeDefined());
		first.unmount();

		const second = renderHookWithProviders(() => useGetBilling(), {
			store: first.store,
		});
		await waitFor(() => expect(get.calls()).toBe(2));
		expect(second.result.current.billing).toStrictEqual(
			BILLING_STATES.freeNeverSubscribed,
		);
	});
});

describe('useStartCheckout and useOpenPortal', () => {
	it('WHEN checkout answers THEN POST /billing/checkout is sent with no body, its link is the result, and GET /billing is not asked again', async () => {
		const get = answerBilling([BILLING_STATES.freeNeverSubscribed]);
		const bodies: string[] = [];
		server.use(
			http.post(CHECKOUT_URL, async ({ request }) => {
				bodies.push(await request.text());
				return ok(stripeLink());
			}),
		);

		const { result } = renderBillingAndActions();
		await waitFor(() => expect(result.current.billing.billing).toBeDefined());

		let outcome: Awaited<
			ReturnType<typeof result.current.checkout.startCheckout>
		> | null = null;
		await act(async () => {
			outcome = await result.current.checkout.startCheckout();
		});

		expect(outcome).toStrictEqual({ ok: true, data: stripeLink() });
		expect(bodies).toStrictEqual(['']);
		expect(get.calls()).toBe(1);
	});

	it.each([
		['checkout', CHECKOUT_URL],
		['the portal', PORTAL_URL],
	] as const)(
		'WHEN %s answers THEN its link is not kept in the store once read',
		async (_route, url) => {
			answerBilling([BILLING_STATES.proRenewing]);
			server.use(http.post(url, () => ok(stripeLink())));

			const { result, store } = renderBillingAndActions();
			await waitFor(() => expect(result.current.billing.billing).toBeDefined());

			await act(async () => {
				await (url === CHECKOUT_URL
					? result.current.checkout.startCheckout()
					: result.current.portal.openPortal());
			});

			expect(JSON.stringify(store.getState().api.mutations)).not.toContain(
				stripeLink().url,
			);
		},
	);

	it('WHEN checkout is refused with 503 BILLING_DISABLED THEN GET /billing is asked again, and it now says billing is off', async () => {
		const get = answerBilling([
			BILLING_STATES.freeNeverSubscribed,
			BILLING_STATES.off,
		]);
		server.use(
			http.post(CHECKOUT_URL, () =>
				fail(
					HTTP_STATUS_CODES.SERVICE_UNAVAILABLE,
					API_ERROR_CODES.BILLING_DISABLED,
					'Billing is not configured on this server',
				),
			),
		);

		const { result } = renderBillingAndActions();
		await waitFor(() => expect(result.current.billing.billing).toBeDefined());

		await act(async () => {
			await result.current.checkout.startCheckout();
		});

		await waitFor(() =>
			expect(result.current.billing.billing).toStrictEqual(BILLING_STATES.off),
		);
		expect(get.calls()).toBe(2);
	});

	it('WHEN the portal is refused with 409 NO_SUBSCRIPTION THEN GET /billing is asked again, and the page can show Free', async () => {
		const get = answerBilling([
			BILLING_STATES.proRenewing,
			BILLING_STATES.freeAfterPro,
		]);
		server.use(
			http.post(PORTAL_URL, () =>
				fail(
					HTTP_STATUS_CODES.CONFLICT,
					API_ERROR_CODES.NO_SUBSCRIPTION,
					'Stripe no longer has this account; it is on Free now',
				),
			),
		);

		const { result } = renderBillingAndActions();
		await waitFor(() => expect(result.current.billing.billing).toBeDefined());

		await act(async () => {
			await result.current.portal.openPortal();
		});

		await waitFor(() =>
			expect(result.current.billing.billing).toStrictEqual(
				BILLING_STATES.freeAfterPro,
			),
		);
		expect(get.calls()).toBe(2);
	});

	it('WHEN the portal is refused with 429 THEN GET /billing is not asked again: the plan did not change', async () => {
		const get = answerBilling([BILLING_STATES.proRenewing]);
		server.use(
			http.post(PORTAL_URL, () =>
				fail(
					HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
					API_ERROR_CODES.TOO_MANY_REQUESTS,
					'Too many requests',
					{ headers: { 'Retry-After': '60' } },
				),
			),
		);

		const { result } = renderBillingAndActions();
		await waitFor(() => expect(result.current.billing.billing).toBeDefined());

		let outcome: Awaited<
			ReturnType<typeof result.current.portal.openPortal>
		> | null = null;
		await act(async () => {
			outcome = await result.current.portal.openPortal();
		});

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: API_ERROR_CODES.TOO_MANY_REQUESTS },
		});
		expect(get.calls()).toBe(1);
	});
});
