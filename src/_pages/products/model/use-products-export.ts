'use client';

import { useCallback } from 'react';

import { type ExportProductsArgs, useExportProducts } from '@/entities/product';

import {
	CLIENT_ERROR_CODES,
	getErrorMessage,
	isAnswerCutShort,
} from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { saveObjectUrl } from '@/shared/lib';
import { useRetryAfterCountdown, useSingleFlight } from '@/shared/lib/hooks';
import { toast } from '@/shared/ui';

import { exportedFile, PRODUCTS_COPY } from '../config';

// A wait counts down beside the button, and a file cut short has its own copy.
const HANDLED_CODES: readonly string[] = [
	API_ERROR_CODES.TOO_MANY_REQUESTS,
	CLIENT_ERROR_CODES.UNKNOWN_ERROR,
];

interface UseProductsExportReturn {
	exportProducts: () => Promise<void>;
	isExporting: boolean;
	waitSeconds: number;
}

export function useProductsExport(
	filters: ExportProductsArgs,
): UseProductsExportReturn {
	const { exportProducts: download } = useExportProducts({
		handledCodes: HANDLED_CODES,
	});
	const { remaining, isBlocked, start: blockFor } = useRetryAfterCountdown();
	const { pending, run } = useSingleFlight<'export'>(isBlocked);

	const exportProducts = useCallback(async (): Promise<void> => {
		await run('export', async () => {
			const result = await download(filters);
			if (result.ok) {
				saveObjectUrl(result.data.objectUrl, result.data.fileName);
				toast.success(exportedFile(result.data.fileName));
				return;
			}

			const { error } = result;
			if (isAnswerCutShort(error)) {
				toast.error(PRODUCTS_COPY.exportStopped);
			} else if (
				error.code === API_ERROR_CODES.TOO_MANY_REQUESTS &&
				(error.retryAfterSeconds ?? 0) > 0
			) {
				blockFor(error.retryAfterSeconds);
			} else if (HANDLED_CODES.includes(error.code)) {
				toast.error(getErrorMessage(error));
			}
		});
	}, [run, download, filters, blockFor]);

	return {
		exportProducts,
		isExporting: pending !== null,
		waitSeconds: remaining,
	};
}
