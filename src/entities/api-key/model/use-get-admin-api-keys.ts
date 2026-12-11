'use client';

import { useMemo } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import {
	type GetAdminApiKeysArgs,
	useGetAdminApiKeysInfiniteQuery,
} from '../api/api-key';
import type { AdminApiKey } from './get-admin-api-keys';

interface UseGetAdminApiKeysReturn {
	apiKeys: AdminApiKey[];
	hasMore: boolean;
	loadMore: () => void;
	isLoading: boolean;
	isLoadingMore: boolean;
	isRefreshing: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useGetAdminApiKeys(
	args: GetAdminApiKeysArgs | null = {},
): UseGetAdminApiKeysReturn {
	const {
		currentData,
		hasNextPage,
		fetchNextPage,
		isFetching,
		isFetchingNextPage,
		error,
		refetch,
	} = useGetAdminApiKeysInfiniteQuery(args ?? skipToken);

	const apiKeys = useMemo(
		() => currentData?.pages.flatMap((page) => page.items) ?? [],
		[currentData],
	);

	return {
		apiKeys,
		hasMore: hasNextPage,
		loadMore: () => {
			if (args !== null) void fetchNextPage();
		},
		// currentData, not data: after a filter change the old filter's rows must not pass for the new one's.
		isLoading: currentData === undefined && isFetching,
		isLoadingMore: isFetchingNextPage,
		isRefreshing: isFetching && !isFetchingNextPage,
		error: error ? getRelayError(error) : null,
		refetch: () => {
			// RTK throws when a skipped query is refetched.
			if (args !== null) void refetch();
		},
	};
}
