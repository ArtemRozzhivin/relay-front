'use client';

import { useCallback, useState } from 'react';
import { useDispatch } from 'react-redux';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { uploadApi } from '../api/upload';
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
	const dispatch =
		useDispatch<ThunkDispatch<unknown, unknown, UnknownAction>>();
	const [inFlight, setInFlight] = useState(0);

	const createUploadSlip = useCallback(async (): Promise<
		Result<UploadSlip>
	> => {
		setInFlight((count) => count + 1);
		try {
			const data = await dispatch(
				// Untracked: a tracked mutation would keep the slip's signed policy in the store.
				uploadApi.endpoints.createUploadSlip.initiate(undefined, {
					track: false,
				}),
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
	}, [dispatch, handledCodes]);

	return { createUploadSlip, isLoading: inFlight > 0 };
}
