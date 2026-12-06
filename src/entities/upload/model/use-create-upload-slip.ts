'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { useCreateUploadSlipMutation } from '../api/upload';
import type { UploadSlip } from './upload';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseCreateUploadSlipOptions {
	handledCodes?: readonly string[];
}

interface UseCreateUploadSlipReturn {
	createUploadSlip: () => Promise<Result<UploadSlip>>;
	isLoading: boolean;
}

export function useCreateUploadSlip({
	handledCodes = NO_HANDLED_CODES,
}: UseCreateUploadSlipOptions = {}): UseCreateUploadSlipReturn {
	const [mutate, { isLoading }] = useCreateUploadSlipMutation();

	const createUploadSlip = useCallback(async (): Promise<
		Result<UploadSlip>
	> => {
		try {
			return { ok: true, data: await mutate().unwrap() };
		} catch (caught) {
			const error = getRelayError(caught);
			if (error.kind !== 'network' && !handledCodes.includes(error.code)) {
				toast.error(getErrorMessage(caught));
			}
			return { ok: false, error };
		}
	}, [mutate, handledCodes]);

	return { createUploadSlip, isLoading };
}
