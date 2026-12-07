'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { useRetryDeadLettersMutation } from '../api/job';
import type {
	RetryDeadLettersRequest,
	RetryDeadLettersResult,
} from './retry-dead-letters';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseRetryDeadLettersOptions {
	handledCodes?: readonly string[];
}

interface UseRetryDeadLettersReturn {
	retryDeadLetters: (
		request: RetryDeadLettersRequest,
	) => Promise<Result<RetryDeadLettersResult>>;
	isLoading: boolean;
}

export function useRetryDeadLetters({
	handledCodes = NO_HANDLED_CODES,
}: UseRetryDeadLettersOptions = {}): UseRetryDeadLettersReturn {
	const [mutate, { isLoading }] = useRetryDeadLettersMutation();

	const retryDeadLetters = useCallback(
		async (
			request: RetryDeadLettersRequest,
		): Promise<Result<RetryDeadLettersResult>> => {
			try {
				return { ok: true, data: await mutate(request).unwrap() };
			} catch (caught) {
				const error = getRelayError(caught);
				if (error.kind !== 'network' && !handledCodes.includes(error.code)) {
					toast.error(getErrorMessage(caught));
				}
				return { ok: false, error };
			}
		},
		[mutate, handledCodes],
	);

	return { retryDeadLetters, isLoading };
}
