'use client';

import { useCallback } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import { useGetJobQuery } from '../api/job';
import type { Job } from './job';

interface UseJobOptions {
	refetchOnMountOrArgChange?: boolean;
}

interface UseJobReturn {
	job: Job | undefined;
	isLoading: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useJob(
	id: string | null,
	{ refetchOnMountOrArgChange = false }: UseJobOptions = {},
): UseJobReturn {
	const { currentData, isFetching, error, refetch } = useGetJobQuery(
		id ?? skipToken,
		{ refetchOnMountOrArgChange },
	);

	const refetchStarted = useCallback(() => {
		// RTK throws when a skipped query is refetched.
		if (id !== null) void refetch();
	}, [id, refetch]);

	return {
		// currentData, not data: when the id changes, the previous job must not show as this one.
		job: currentData,
		isLoading: currentData === undefined && isFetching,
		error: error ? getRelayError(error) : null,
		refetch: refetchStarted,
	};
}
