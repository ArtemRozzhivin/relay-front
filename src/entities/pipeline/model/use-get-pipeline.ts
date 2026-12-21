'use client';

import { useCallback } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import { useGetPipelineQuery } from '../api/pipeline';
import type { Pipeline } from './pipeline';

interface UseGetPipelineReturn {
	pipeline: Pipeline | undefined;
	isLoading: boolean;
	error: RelayError | null;
	refetch: () => Promise<void>;
}

interface UseGetPipelineOptions {
	refetchOnMountOrArgChange?: boolean;
}

export function useGetPipeline(
	id: string | null | undefined,
	{ refetchOnMountOrArgChange = false }: UseGetPipelineOptions = {},
): UseGetPipelineReturn {
	const { currentData, isFetching, error, refetch } = useGetPipelineQuery(
		id ? id : skipToken,
		{ refetchOnMountOrArgChange },
	);

	const refetchStarted = useCallback(async () => {
		// RTK throws when a skipped query is refetched.
		if (id) await refetch();
	}, [id, refetch]);

	return {
		// currentData, not data: when the id changes, the previous pipeline must not show as this one.
		pipeline: currentData,
		isLoading: currentData === undefined && isFetching,
		error: error ? getRelayError(error) : null,
		refetch: refetchStarted,
	};
}
