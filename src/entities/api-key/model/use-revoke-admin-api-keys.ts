'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { useRevokeAdminApiKeysMutation } from '../api/api-key';
import type {
	RevokeAdminApiKeysRequest,
	RevokeAdminApiKeysResult,
} from './revoke-admin-api-keys';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseRevokeAdminApiKeysOptions {
	handledCodes?: readonly string[];
}

interface UseRevokeAdminApiKeysReturn {
	revokeAdminApiKeys: (
		request: RevokeAdminApiKeysRequest,
	) => Promise<Result<RevokeAdminApiKeysResult>>;
	isLoading: boolean;
}

export function useRevokeAdminApiKeys({
	handledCodes = NO_HANDLED_CODES,
}: UseRevokeAdminApiKeysOptions = {}): UseRevokeAdminApiKeysReturn {
	const [mutate, { isLoading }] = useRevokeAdminApiKeysMutation();

	const revokeAdminApiKeys = useCallback(
		async (
			request: RevokeAdminApiKeysRequest,
		): Promise<Result<RevokeAdminApiKeysResult>> => {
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

	return { revokeAdminApiKeys, isLoading };
}
