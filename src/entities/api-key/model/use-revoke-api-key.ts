'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { useRevokeApiKeyMutation } from '../api/api-key';
import type { ApiKey } from './api-key';
import type { RevokeApiKeyArgs } from './revoke-api-key';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseRevokeApiKeyOptions {
	handledCodes?: readonly string[];
}

interface UseRevokeApiKeyReturn {
	revokeApiKey: (args: RevokeApiKeyArgs) => Promise<Result<ApiKey>>;
	isLoading: boolean;
}

export function useRevokeApiKey({
	handledCodes = NO_HANDLED_CODES,
}: UseRevokeApiKeyOptions = {}): UseRevokeApiKeyReturn {
	const [mutate, { isLoading }] = useRevokeApiKeyMutation();

	const revokeApiKey = useCallback(
		async (args: RevokeApiKeyArgs): Promise<Result<ApiKey>> => {
			try {
				return { ok: true, data: await mutate(args).unwrap() };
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

	return { revokeApiKey, isLoading };
}
