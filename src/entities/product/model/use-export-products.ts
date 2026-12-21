'use client';

import { useCallback } from 'react';

import { getRelayError, toastRequestFailure } from '@/shared/api';
import type { Result } from '@/shared/types';

import { useExportProductsMutation } from '../api/product';
import type { ExportProductsArgs, ProductsExport } from './export-products';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseExportProductsOptions {
	handledCodes?: readonly string[];
}

interface UseExportProductsReturn {
	exportProducts: (
		filters: ExportProductsArgs,
	) => Promise<Result<ProductsExport>>;
	isLoading: boolean;
}

export function useExportProducts({
	handledCodes = NO_HANDLED_CODES,
}: UseExportProductsOptions = {}): UseExportProductsReturn {
	const [mutate, { isLoading }] = useExportProductsMutation();

	const exportProducts = useCallback(
		async (filters: ExportProductsArgs): Promise<Result<ProductsExport>> => {
			try {
				return { ok: true, data: await mutate(filters).unwrap() };
			} catch (caught) {
				const error = getRelayError(caught);
				toastRequestFailure(error, { handledCodes });
				return { ok: false, error };
			}
		},
		[mutate, handledCodes],
	);

	return { exportProducts, isLoading };
}
