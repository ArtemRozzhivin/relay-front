'use client';

import { useCallback } from 'react';

import { getRelayError, toastRequestFailure } from '@/shared/api';
import type { Result } from '@/shared/types';

import { useStartCheckoutMutation } from '../api/billing';
import type { StripeLink } from './billing';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseStartCheckoutOptions {
	handledCodes?: readonly string[];
}

interface UseStartCheckoutReturn {
	startCheckout: () => Promise<Result<StripeLink>>;
	isLoading: boolean;
}

export function useStartCheckout({
	handledCodes = NO_HANDLED_CODES,
}: UseStartCheckoutOptions = {}): UseStartCheckoutReturn {
	const [mutate, { isLoading }] = useStartCheckoutMutation();

	const startCheckout = useCallback(async (): Promise<Result<StripeLink>> => {
		try {
			const request = mutate();
			const link = await request.unwrap();
			// A Stripe link must not outlive the navigation, and RTK keeps a mutation's result in the store.
			request.reset();
			return { ok: true, data: link };
		} catch (caught) {
			const error = getRelayError(caught);
			toastRequestFailure(error, { handledCodes });
			return { ok: false, error };
		}
	}, [mutate, handledCodes]);

	return { startCheckout, isLoading };
}
