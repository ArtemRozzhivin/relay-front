import { act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { API_ERROR_CODES, UNKNOWN_ERROR_MESSAGE } from '@/shared/config';
import type { RelayError, Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { deferred } from '@/__tests__/async';
import { stripeLink } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { StripeLink } from './billing';
import { useStripeRedirect } from './use-stripe-redirect';

const REFUSAL: RelayError = {
	kind: 'api',
	status: 409,
	code: API_ERROR_CODES.ALREADY_SUBSCRIBED,
	message: 'This account is already on Pro',
	details: [],
	requestId: 'req-1',
	retryAfterSeconds: null,
	receivedAt: null,
	isCap: false,
};

afterEach(() => {
	vi.restoreAllMocks();
});

function stubNavigation() {
	const assign = vi.fn();
	vi.stubGlobal('location', { ...window.location, assign });
	return assign;
}

function answering(result: Result<StripeLink>) {
	return vi.fn(() => Promise.resolve(result));
}

function restoreFromBackForwardCache(persisted: boolean): void {
	act(() => {
		window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }));
	});
}

describe('useStripeRedirect', () => {
	it('WHEN the link is https THEN the browser goes there once, and the action stays busy after the answer', async () => {
		const assign = stubNavigation();
		const { result } = renderHookWithProviders(() => useStripeRedirect());

		let refusal: RelayError | null | undefined;
		await act(async () => {
			refusal = await result.current.goToStripe(
				answering({ ok: true, data: stripeLink() }),
			);
		});

		expect(refusal).toBeNull();
		expect(assign).toHaveBeenCalledExactlyOnceWith(stripeLink().url);
		expect(result.current.isBusy).toBe(true);
	});

	it.each([
		['http:', 'http://checkout.stripe.com/c/pay/cs_test_a1b2c3'],
		['javascript:', 'javascript:alert(document.cookie)'],
	])(
		'WHEN the link is %s THEN the browser stays, the generic error is toasted and the action is free again',
		async (_protocol, url) => {
			const assign = stubNavigation();
			const error = vi.spyOn(toast, 'error');
			const { result } = renderHookWithProviders(() => useStripeRedirect());

			await act(async () => {
				await result.current.goToStripe(
					answering({ ok: true, data: stripeLink({ url }) }),
				);
			});

			expect(assign).not.toHaveBeenCalled();
			expect(error).toHaveBeenCalledExactlyOnceWith(UNKNOWN_ERROR_MESSAGE);
			expect(result.current.isBusy).toBe(false);
		},
	);

	it('WHEN the link is refused THEN the refusal is returned for the caller, the browser stays and the action is free again', async () => {
		const assign = stubNavigation();
		const { result } = renderHookWithProviders(() => useStripeRedirect());

		let refusal: RelayError | null | undefined;
		await act(async () => {
			refusal = await result.current.goToStripe(
				answering({ ok: false, error: REFUSAL }),
			);
		});

		expect(refusal).toBe(REFUSAL);
		expect(assign).not.toHaveBeenCalled();
		expect(result.current.isBusy).toBe(false);
	});

	it('WHEN it is called twice in the same tick THEN the link is asked for once', async () => {
		const assign = stubNavigation();
		const askForLink = answering({ ok: true, data: stripeLink() });
		const { result } = renderHookWithProviders(() => useStripeRedirect());

		await act(async () => {
			await Promise.all([
				result.current.goToStripe(askForLink),
				result.current.goToStripe(askForLink),
			]);
		});

		expect(askForLink).toHaveBeenCalledOnce();
		expect(assign).toHaveBeenCalledOnce();
	});

	it('WHEN the request is running THEN the action is busy, and free again once refused', async () => {
		stubNavigation();
		const answer = deferred<Result<StripeLink>>();
		const { result } = renderHookWithProviders(() => useStripeRedirect());

		let call!: Promise<RelayError | null>;
		act(() => {
			call = result.current.goToStripe(() => answer.promise);
		});
		expect(result.current.isBusy).toBe(true);

		await act(async () => {
			answer.resolve({ ok: false, error: REFUSAL });
			await call;
		});
		expect(result.current.isBusy).toBe(false);
	});

	it('WHEN it is called again after a link arrived THEN no second link is asked for', async () => {
		const assign = stubNavigation();
		const askForLink = answering({ ok: true, data: stripeLink() });
		const { result } = renderHookWithProviders(() => useStripeRedirect());

		await act(async () => {
			await result.current.goToStripe(askForLink);
		});
		await act(async () => {
			await result.current.goToStripe(askForLink);
		});

		expect(askForLink).toHaveBeenCalledOnce();
		expect(assign).toHaveBeenCalledOnce();
	});

	it('WHEN the page is restored from the back/forward cache THEN the action is free again and a new link is asked for', async () => {
		const assign = stubNavigation();
		const askForLink = answering({ ok: true, data: stripeLink() });
		const { result } = renderHookWithProviders(() => useStripeRedirect());
		await act(async () => {
			await result.current.goToStripe(askForLink);
		});

		restoreFromBackForwardCache(false);
		expect(result.current.isBusy).toBe(true);

		restoreFromBackForwardCache(true);
		expect(result.current.isBusy).toBe(false);

		await act(async () => {
			await result.current.goToStripe(askForLink);
		});
		expect(askForLink).toHaveBeenCalledTimes(2);
		expect(assign).toHaveBeenCalledTimes(2);
	});

	it('WHEN the hook unmounts before the link arrives THEN the browser stays', async () => {
		const assign = stubNavigation();
		const answer = deferred<Result<StripeLink>>();
		const { result, unmount } = renderHookWithProviders(() =>
			useStripeRedirect(),
		);

		let call!: Promise<RelayError | null>;
		act(() => {
			call = result.current.goToStripe(() => answer.promise);
		});
		unmount();
		answer.resolve({ ok: true, data: stripeLink() });
		await call;

		expect(assign).not.toHaveBeenCalled();
	});
});
