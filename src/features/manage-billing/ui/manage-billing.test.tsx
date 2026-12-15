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

import { ManageBilling } from './manage-billing';

const PORTAL_URL = `${apiUrl}${API_ROUTES.BILLING.PORTAL}`;
const PORTAL_LINK = stripeLink({
	url: 'https://billing.stripe.com/p/session/test_a1b2c3',
});

afterEach(() => {
	vi.restoreAllMocks();
});

function stubNavigation() {
	const assign = vi.fn();
	vi.stubGlobal('location', { ...window.location, assign });
	return assign;
}

function answerPortal(answer: () => Response | Promise<Response>) {
	let calls = 0;
	server.use(
		http.post(PORTAL_URL, () => {
			calls += 1;
			return answer();
		}),
	);
	return { calls: () => calls };
}

function renderManage() {
	renderWithProviders(<ManageBilling />);
	return () => screen.getByRole('button', { name: 'Manage billing' });
}

function spyOnErrorToasts(): () => unknown[] {
	const spy = vi.spyOn(toast, 'error');
	return () => spy.mock.calls.map(([message]) => message);
}

describe('ManageBilling', () => {
	it('WHEN it renders THEN Manage billing is an outline button, and no Portal link is asked for before a click', async () => {
		const portal = answerPortal(() => ok(PORTAL_LINK));

		const button = renderManage();
		await act(settle);

		expect(button()).toHaveAttribute('data-variant', 'outline');
		expect(button()).not.toHaveAttribute('aria-disabled', 'true');
		expect(portal.calls()).toBe(0);
	});

	it('WHEN Manage billing is double-clicked THEN one link is asked for, the button is aria-disabled until the answer, and after it the browser goes to the Portal and the button stays disabled', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const held = deferred();
		const portal = answerPortal(async () => {
			await held.promise;
			return ok(PORTAL_LINK);
		});
		const button = renderManage();

		await user.dblClick(button());

		expect(button()).toHaveAttribute('aria-disabled', 'true');
		await user.click(button());
		expect(portal.calls()).toBe(1);

		held.resolve();
		await waitFor(() =>
			expect(assign).toHaveBeenCalledExactlyOnceWith(PORTAL_LINK.url),
		);
		expect(button()).toHaveAttribute('aria-disabled', 'true');

		await user.click(button());
		await act(settle);
		expect(portal.calls()).toBe(1);
		expect(assign).toHaveBeenCalledOnce();
	});

	it.each([
		['http:', 'http://billing.stripe.com/p/session/test_a1b2c3'],
		['javascript:', 'javascript:alert(document.cookie)'],
	])(
		'WHEN the link is %s THEN the browser stays, "Something went wrong. Please try again." is toasted and Manage billing is enabled again',
		async (_protocol, url) => {
			const user = userEvent.setup();
			const assign = stubNavigation();
			const toasted = spyOnErrorToasts();
			answerPortal(() => ok(stripeLink({ url })));
			const button = renderManage();

			await user.click(button());

			await waitFor(() =>
				expect(toasted()).toStrictEqual([UNKNOWN_ERROR_MESSAGE]),
			);
			expect(assign).not.toHaveBeenCalled();
			expect(button()).toHaveAttribute('aria-disabled', 'false');
		},
	);

	it.each([
		[
			'409 NO_SUBSCRIPTION',
			() =>
				fail(
					HTTP_STATUS_CODES.CONFLICT,
					API_ERROR_CODES.NO_SUBSCRIPTION,
					'Stripe no longer has this account; it is on Free now',
				),
			'Stripe no longer has this account; it is on Free now',
		],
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
		'WHEN the Portal gets %s THEN its copy is toasted, the browser stays and Manage billing is enabled again',
		async (_case, answer, copy) => {
			const user = userEvent.setup();
			const assign = stubNavigation();
			const toasted = spyOnErrorToasts();
			answerPortal(answer);
			const button = renderManage();

			await user.click(button());

			await waitFor(() => expect(toasted()).toStrictEqual([copy]));
			await waitFor(() =>
				expect(button()).toHaveAttribute('aria-disabled', 'false'),
			);
			expect(assign).not.toHaveBeenCalled();
		},
	);

	it('WHEN the page comes back from the back/forward cache after a link THEN Manage billing is enabled again and a click asks for a new link', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const portal = answerPortal(() => ok(PORTAL_LINK));
		const button = renderManage();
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
		expect(portal.calls()).toBe(2);
	});
});
