'use client';

import { useCallback } from 'react';

import { useStartCheckout, useStripeRedirect } from '@/entities/billing';

import { API_ERROR_CODES } from '@/shared/config';

const HANDLED_CODES: readonly string[] = [API_ERROR_CODES.ALREADY_SUBSCRIBED];

interface UseUpgradePlanReturn {
	upgrade: () => Promise<void>;
	isBusy: boolean;
}

export function useUpgradePlan(
	onAlreadySubscribed: () => void,
): UseUpgradePlanReturn {
	const { startCheckout } = useStartCheckout({ handledCodes: HANDLED_CODES });
	const { goToStripe, isBusy } = useStripeRedirect();

	const upgrade = useCallback(async (): Promise<void> => {
		const refusal = await goToStripe(startCheckout);
		// Stripe holds a payment Relay hasn't synced yet: the page waits for Pro instead of an error.
		if (refusal?.code === API_ERROR_CODES.ALREADY_SUBSCRIBED) {
			onAlreadySubscribed();
		}
	}, [goToStripe, startCheckout, onAlreadySubscribed]);

	return { upgrade, isBusy };
}
