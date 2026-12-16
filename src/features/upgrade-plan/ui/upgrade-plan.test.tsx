import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import {
	API_ERROR_CODES,
	API_ROUTES,
	HTTP_STATUS_CODES,
	UNKNOWN_ERROR_MESSAGE,
} from '@/shared/config';
import { toast } from '@/shared/ui';

import { deferred, settle } from '@/__tests__/async';
import { stripeLink } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { UpgradePlan } from './upgrade-plan';

const CHECKOUT_URL = `${apiUrl}${API_ROUTES.BILLING.CHECKOUT}`;
const UPGRADE = 'Upgrade to Pro — $19/month';

afterEach(() => {
	vi.restoreAllMocks();
});

function stubNavigation() {
	const assign = vi.fn();
	vi.stubGlobal('location', { ...window.location, assign });
	return assign;
}

function answerCheckout(answer: () => Response | Promise<Response>) {
	let calls = 0;
	server.use(
		http.post(CHECKOUT_URL, () => {
			calls += 1;
			return answer();
		}),
	);
	return { calls: () => calls };
}

function renderUpgrade(onAlreadySubscribed = vi.fn(), reactStrictMode = false) {
	renderWithProviders(
		<UpgradePlan onAlreadySubscribed={onAlreadySubscribed} />,
		{ reactStrictMode },
	);
	return {
		onAlreadySubscribed,
		button: () => screen.getByRole('button', { name: UPGRADE }),
	};
}

function spyOnErrorToasts(): () => unknown[] {
	const spy = vi.spyOn(toast, 'error');
	return () => spy.mock.calls.map(([message]) => message);
}

describe('UpgradePlan', () => {
	it('WHEN it renders THEN Upgrade offers Pro at its price, and no link is asked for before a click', async () => {
		const checkout = answerCheckout(() => ok(stripeLink()));

		const { button } = renderUpgrade();
		await act(settle);

		expect(button()).toHaveAttribute('data-variant', 'solid');
		expect(button()).not.toHaveAttribute('aria-disabled', 'true');
		expect(checkout.calls()).toBe(0);
	});

	it('WHEN Upgrade is double-clicked THEN one link is asked for, the button is aria-disabled until the answer, and after it the browser goes to the link and the button stays disabled', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const held = deferred();
		const checkout = answerCheckout(async () => {
			await held.promise;
			return ok(stripeLink());
		});
		const { button } = renderUpgrade();

		await user.dblClick(button());

		expect(button()).toHaveAttribute('aria-disabled', 'true');
		await user.click(button());
		expect(checkout.calls()).toBe(1);

		held.resolve();
		await waitFor(() =>
			expect(assign).toHaveBeenCalledExactlyOnceWith(stripeLink().url),
		);
		expect(button()).toHaveAttribute('aria-disabled', 'true');

		await user.click(button());
		await act(settle);
		expect(checkout.calls()).toBe(1);
		expect(assign).toHaveBeenCalledOnce();
	});

	it.each([
		['http:', 'http://checkout.stripe.com/c/pay/cs_test_a1b2c3'],
		['javascript:', 'javascript:alert(document.cookie)'],
	])(
		'WHEN the link is %s THEN the browser stays, "Something went wrong. Please try again." is toasted and Upgrade is enabled again',
		async (_protocol, url) => {
			const user = userEvent.setup();
			const assign = stubNavigation();
			const toasted = spyOnErrorToasts();
			answerCheckout(() => ok(stripeLink({ url })));
			const { button } = renderUpgrade();

			await user.click(button());

			await waitFor(() =>
				expect(toasted()).toStrictEqual([UNKNOWN_ERROR_MESSAGE]),
			);
			expect(assign).not.toHaveBeenCalled();
			expect(button()).toHaveAttribute('aria-disabled', 'false');
		},
	);

	it('WHEN checkout is refused with 409 ALREADY_SUBSCRIBED THEN the page is told to wait for Pro, nothing is toasted and the browser stays', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const toasted = spyOnErrorToasts();
		answerCheckout(() =>
			fail(
				HTTP_STATUS_CODES.CONFLICT,
				API_ERROR_CODES.ALREADY_SUBSCRIBED,
				'This account is already on Pro',
			),
		);
		const { onAlreadySubscribed, button } = renderUpgrade();

		await user.click(button());

		await waitFor(() => expect(onAlreadySubscribed).toHaveBeenCalledOnce());
		expect(toasted()).toStrictEqual([]);
		expect(assign).not.toHaveBeenCalled();
		expect(button()).toHaveAttribute('aria-disabled', 'false');
	});

	it.each([
		[
			'503 BILLING_DISABLED',
			() =>
				fail(
					HTTP_STATUS_CODES.SERVICE_UNAVAILABLE,
					API_ERROR_CODES.BILLING_DISABLED,
					'Billing is not configured on this server',
				),
			'Billing is off on this server.',
		],
		[
			'429 with a wait',
			() =>
				fail(
					HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
					API_ERROR_CODES.TOO_MANY_REQUESTS,
					'Too many requests',
					{ headers: { 'Retry-After': '60' } },
				),
			'Too many requests — try again in 60 s.',
		],
		[
			'no answer',
			() => HttpResponse.error(),
			"Can't reach Relay. Check your connection.",
		],
	])(
		'WHEN checkout gets %s THEN its copy is toasted, the browser stays and Upgrade is enabled again',
		async (_case, answer, copy) => {
			const user = userEvent.setup();
			const assign = stubNavigation();
			const toasted = spyOnErrorToasts();
			answerCheckout(answer);
			const { onAlreadySubscribed, button } = renderUpgrade();

			await user.click(button());

			await waitFor(() => expect(toasted()).toStrictEqual([copy]));
			await waitFor(() =>
				expect(button()).toHaveAttribute('aria-disabled', 'false'),
			);
			expect(assign).not.toHaveBeenCalled();
			expect(onAlreadySubscribed).not.toHaveBeenCalled();
		},
	);

	it('WHEN the page comes back from the back/forward cache after a link THEN Upgrade is enabled again and a click asks for a new link', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const checkout = answerCheckout(() => ok(stripeLink()));
		const { button } = renderUpgrade();
		await user.click(button());
		await waitFor(() => expect(assign).toHaveBeenCalledOnce());

		act(() => {
			window.dispatchEvent(
				new PageTransitionEvent('pageshow', { persisted: true }),
			);
		});

		expect(button()).toHaveAttribute('aria-disabled', 'false');
		await user.click(button());
		await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
		expect(checkout.calls()).toBe(2);
	});

	it('WHEN it runs in Strict Mode THEN a click still asks for one link and the browser goes there once', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const checkout = answerCheckout(() => ok(stripeLink()));
		const { button } = renderUpgrade(vi.fn(), true);

		await user.click(button());

		await waitFor(() =>
			expect(assign).toHaveBeenCalledExactlyOnceWith(stripeLink().url),
		);
		expect(checkout.calls()).toBe(1);
	});
});
