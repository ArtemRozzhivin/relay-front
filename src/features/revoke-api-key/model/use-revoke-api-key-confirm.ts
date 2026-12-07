'use client';

import { useCallback, useState } from 'react';

import { useGetApiKeys, useRevokeApiKey } from '@/entities/api-key';

import { API_ERROR_CODES } from '@/shared/config';
import { toast } from '@/shared/ui';

interface UseRevokeApiKeyConfirmReturn {
	isOpen: boolean;
	open: () => void;
	close: () => void;
	confirm: () => Promise<void>;
	isRevoking: boolean;
}

export function useRevokeApiKeyConfirm(
	id: string,
): UseRevokeApiKeyConfirmReturn {
	const [isOpen, setIsOpen] = useState(false);
	const { revokeApiKey, isLoading } = useRevokeApiKey();
	const { refetch: refetchKeys } = useGetApiKeys();

	const open = useCallback(() => setIsOpen(true), []);
	const close = useCallback(() => setIsOpen(false), []);

	const confirm = useCallback(async () => {
		const result = await revokeApiKey({ id });

		if (result.ok) {
			setIsOpen(false);
			toast.success('API key revoked.');
			return;
		}

		if (result.error.code === API_ERROR_CODES.API_KEY_NOT_FOUND) {
			setIsOpen(false);
			// A refused revoke invalidates no tag, so the stale row stays until the list is fetched again.
			refetchKeys();
		}
	}, [id, revokeApiKey, refetchKeys]);

	return { isOpen, open, close, confirm, isRevoking: isLoading };
}
