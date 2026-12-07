'use client';

import { useCallback } from 'react';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import { useGetApiKeysQuery } from '../api/api-key';
import type { ApiKey } from './api-key';

interface UseGetApiKeysReturn {
	// Undefined until loaded, so "no keys yet" is never mistaken for "no active key".
	apiKeys: ApiKey[] | undefined;
	isLoading: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useGetApiKeys(): UseGetApiKeysReturn {
	const { currentData, isFetching, error, refetch } = useGetApiKeysQuery();

	const refetchKeys = useCallback(() => {
		void refetch();
	}, [refetch]);

	return {
		apiKeys: currentData,
		isLoading: currentData === undefined && isFetching,
		error: error ? getRelayError(error) : null,
		refetch: refetchKeys,
	};
}
