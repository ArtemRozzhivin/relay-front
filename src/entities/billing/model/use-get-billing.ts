'use client';

import { useCallback } from 'react';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import { useGetBillingQuery } from '../api/billing';
import type { Billing } from './billing';

interface UseGetBillingOptions {
	pollingInterval?: number;
}

interface UseGetBillingReturn {
	billing: Billing | undefined;
	requestedAt: number | undefined;
	isLoading: boolean;
	isFetching: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useGetBilling({
	pollingInterval = 0,
}: UseGetBillingOptions = {}): UseGetBillingReturn {
	// Usage moves on other screens and in other tabs, and no socket event says the plan changed.
	const { currentData, startedTimeStamp, isFetching, error, refetch } =
		useGetBillingQuery(undefined, {
			refetchOnMountOrArgChange: true,
			pollingInterval,
		});

	const refetchBilling = useCallback(() => {
		void refetch();
	}, [refetch]);

	return {
		billing: currentData,
		// The latest request's start: the data's own only once it has answered, and without an error.
		requestedAt: startedTimeStamp,
		isLoading: currentData === undefined && isFetching,
		isFetching,
		error: error ? getRelayError(error) : null,
		refetch: refetchBilling,
	};
}
