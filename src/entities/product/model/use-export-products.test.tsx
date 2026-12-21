import { act } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, server, TEST_REQUEST_ID } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import type { Result } from '@/shared/types';

import { stubDownloads } from '@/__tests__/downloads';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { ExportProductsArgs, ProductsExport } from './export-products';
import { useExportProducts } from './use-export-products';

const CSV = '﻿sku,name,price\nMUG-01,Stoneware mug,12.00\n';

function serveExport(headers: Record<string, string> = {}): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.EXPORT}`, ({ request }) => {
			searches.push(new URL(request.url).search);
			return new HttpResponse(CSV, {
				headers: {
					'Content-Type': 'text/csv; charset=utf-8',
					'X-Request-Id': TEST_REQUEST_ID,
					...headers,
				},
			});
		}),
	);
	return searches;
}

async function exportWith(
	filters: ExportProductsArgs,
): Promise<Result<ProductsExport>> {
	const { result } = renderHookWithProviders(() => useExportProducts());
	let outcome: Result<ProductsExport> | undefined;
	await act(async () => {
		outcome = await result.current.exportProducts(filters);
	});
	if (outcome === undefined) throw new Error('The export never settled');
	return outcome;
}

describe('useExportProducts', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN filters are given THEN the export asks with each one set, a list repeated, and no page size or cursor', async () => {
		stubDownloads();
		const searches = serveExport();

		await exportWith({
			q: 'mug',
			priceMin: 0,
			priceMax: 5000,
			enrichment: ['READY', 'FAILED'],
			category: ['kitchen'],
		});
		await exportWith({ q: undefined, enrichment: undefined });

		expect(searches).toStrictEqual([
			'?q=mug&priceMin=0&priceMax=5000&enrichment=READY&enrichment=FAILED&category=kitchen',
			'',
		]);
	});

	it('WHEN Relay names the file THEN the export carries that name and an object URL of the whole answer', async () => {
		const downloads = stubDownloads();
		serveExport({
			'Content-Disposition': 'attachment; filename="products-2026-12-21.csv"',
		});

		const outcome = await exportWith({});

		expect(outcome).toStrictEqual({
			ok: true,
			data: {
				objectUrl: downloads.made()[0],
				fileName: 'products-2026-12-21.csv',
			},
		});
		expect(
			await downloads.savedText({ name: '', url: downloads.made()[0] }),
		).toBe(CSV);
	});

	it("WHEN Relay's name can't be read THEN the file is named for the day in UTC, as Relay names it", async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-12-21T23:30:00-05:00'));
		stubDownloads();
		serveExport();

		const outcome = await exportWith({});

		expect(outcome.ok && outcome.data.fileName).toBe('products-2026-12-22.csv');
	});
});
