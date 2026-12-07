'use client';

import { useCallback, useState } from 'react';
import { useDispatch } from 'react-redux';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { apiKeyApi } from '../api/api-key';
import type { CreateApiKeyRequest, CreatedApiKey } from './create-api-key';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseCreateApiKeyOptions {
	handledCodes?: readonly string[];
}

interface UseCreateApiKeyReturn {
	createApiKey: (
		request: CreateApiKeyRequest,
	) => Promise<Result<CreatedApiKey>>;
	isLoading: boolean;
}

export function useCreateApiKey({
	handledCodes = NO_HANDLED_CODES,
}: UseCreateApiKeyOptions = {}): UseCreateApiKeyReturn {
	const dispatch =
		useDispatch<ThunkDispatch<unknown, unknown, UnknownAction>>();
	const [inFlight, setInFlight] = useState(0);

	const createApiKey = useCallback(
		async (request: CreateApiKeyRequest): Promise<Result<CreatedApiKey>> => {
			setInFlight((count) => count + 1);
			try {
				const data = await dispatch(
					// Untracked: a tracked mutation would keep its answer, the secret, in the store.
					apiKeyApi.endpoints.createApiKey.initiate(request, { track: false }),
				).unwrap();
				return { ok: true, data };
			} catch (caught) {
				const error = getRelayError(caught);
				if (error.kind !== 'network' && !handledCodes.includes(error.code)) {
					toast.error(getErrorMessage(caught));
				}
				return { ok: false, error };
			} finally {
				setInFlight((count) => count - 1);
			}
		},
		[dispatch, handledCodes],
	);

	return { createApiKey, isLoading: inFlight > 0 };
}
