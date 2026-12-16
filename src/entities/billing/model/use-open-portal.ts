'use client';

import { useCallback } from 'react';

import { getRelayError, toastRequestFailure } from '@/shared/api';
import type { Result } from '@/shared/types';

import { useOpenPortalMutation } from '../api/billing';
import type { StripeLink } from './billing';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseOpenPortalOptions {
	handledCodes?: readonly string[];
}

interface UseOpenPortalReturn {
	openPortal: () => Promise<Result<StripeLink>>;
	isLoading: boolean;
}

export function useOpenPortal({
	handledCodes = NO_HANDLED_CODES,
}: UseOpenPortalOptions = {}): UseOpenPortalReturn {
	const [mutate, { isLoading }] = useOpenPortalMutation();

	const openPortal = useCallback(async (): Promise<Result<StripeLink>> => {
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

	return { openPortal, isLoading };
}
