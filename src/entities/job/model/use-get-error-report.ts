'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { useLazyGetErrorReportQuery } from '../api/job';
import type { ErrorReportLink } from './get-error-report';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseGetErrorReportOptions {
	handledCodes?: readonly string[];
}

interface UseGetErrorReportReturn {
	getErrorReport: (id: string) => Promise<Result<ErrorReportLink> | null>;
	isLoading: boolean;
}

// Fetched on a click, like a mutation: it returns a Result and toasts the failures its caller doesn't handle,
// a network one too, since the error middleware sees only mutations.
export function useGetErrorReport({
	handledCodes = NO_HANDLED_CODES,
}: UseGetErrorReportOptions = {}): UseGetErrorReportReturn {
	const [trigger, { isFetching }] = useLazyGetErrorReportQuery();

	const getErrorReport = useCallback(
		async (id: string): Promise<Result<ErrorReportLink> | null> => {
			try {
				const link = await trigger(id).unwrap();
				// Unmounted mid-request: RTK drops the entry, so the call settles with nothing at all.
				return link === undefined ? null : { ok: true, data: link };
			} catch (caught) {
				const error = getRelayError(caught);
				if (!handledCodes.includes(error.code)) {
					toast.error(getErrorMessage(caught));
				}
				return { ok: false, error };
			}
		},
		[trigger, handledCodes],
	);

	return { getErrorReport, isLoading: isFetching };
}
