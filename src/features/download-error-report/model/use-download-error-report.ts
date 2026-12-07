'use client';

import { useCallback, useRef, useState } from 'react';

import { useGetErrorReport } from '@/entities/job';

import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';

const HANDLED_CODES: readonly string[] = [
	API_ERROR_CODES.ERROR_REPORT_NOT_FOUND,
];

interface UseDownloadErrorReportReturn {
	download: () => Promise<void>;
	isPreparing: boolean;
	isExpired: boolean;
	isBlocked: boolean;
}

export function useDownloadErrorReport(
	jobId: string,
): UseDownloadErrorReportReturn {
	const { getErrorReport, isLoading } = useGetErrorReport({
		handledCodes: HANDLED_CODES,
	});
	const { isBlocked, start: blockFor } = useRetryAfterCountdown();
	const [expiredJobId, setExpiredJobId] = useState<string | null>(null);
	const inFlight = useRef(false);

	const download = useCallback(async (): Promise<void> => {
		// isLoading turns true a render later: a second click before then would open the file twice.
		if (inFlight.current) return;
		inFlight.current = true;
		try {
			const result = await getErrorReport(jobId);
			if (result === null) return;
			if (result.ok) {
				// A navigation, not fetch(): the bucket serves it as a download and allows no cross-origin read.
				window.location.assign(result.data.url);
				return;
			}
			const { error } = result;
			if (error.code === API_ERROR_CODES.ERROR_REPORT_NOT_FOUND) {
				setExpiredJobId(jobId);
			} else if (error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
				blockFor(error.retryAfterSeconds);
			}
		} finally {
			inFlight.current = false;
		}
	}, [getErrorReport, jobId, blockFor]);

	return {
		download,
		isPreparing: isLoading,
		isExpired: expiredJobId === jobId,
		isBlocked,
	};
}
