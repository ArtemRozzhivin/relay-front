'use client';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import { useCountDeadLettersQuery } from '../api/job';
import type { RetryDeadLettersFilter } from './retry-dead-letters';

interface UseCountDeadLettersReturn {
	count: number | undefined;
	isLoading: boolean;
	isFetching: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useCountDeadLetters(
	filter: RetryDeadLettersFilter,
): UseCountDeadLettersReturn {
	const { currentData, isFetching, error, refetch } =
		useCountDeadLettersQuery(filter);

	return {
		count: currentData,
		isLoading: currentData === undefined && isFetching,
		isFetching,
		error: error ? getRelayError(error) : null,
		refetch: () => {
			void refetch();
		},
	};
}
