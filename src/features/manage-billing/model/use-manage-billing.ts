'use client';

import { useCallback } from 'react';

import { useOpenPortal, useStripeRedirect } from '@/entities/billing';

interface UseManageBillingReturn {
	manage: () => Promise<void>;
	isBusy: boolean;
}

export function useManageBilling(): UseManageBillingReturn {
	const { openPortal } = useOpenPortal();
	const { goToStripe, isBusy } = useStripeRedirect();

	const manage = useCallback(async (): Promise<void> => {
		await goToStripe(openPortal);
	}, [goToStripe, openPortal]);

	return { manage, isBusy };
}
