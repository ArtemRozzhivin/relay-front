import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Product } from '@/entities/product';

import {
	apiUrl,
	fail,
	ok,
	pageWithTotal,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import { SAVED_OBJECT_URL_LIFETIME_MS } from '@/shared/lib';
import { toast } from '@/shared/ui';

import { deferred, waitForCountdown } from '@/__tests__/async';
import { stubDownloads } from '@/__tests__/downloads';
import { product } from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { renderWithProviders } from '@/__tests__/test-utils';

import { ProductsPage } from './products';

const CSV =
	'﻿sku,name,price,currency,description,imageUrl,enrichmentStatus\nMUG-01,Stoneware mug,12.00,EUR,,,READY\n';

const NAMED = {
	'Content-Disposition': 'attachment; filename="products-2026-12-21.csv"',
};

const csvAnswer = (headers: Record<string, string> = NAMED): Response =>
	new HttpResponse(CSV, {
		headers: {
			'Content-Type': 'text/csv; charset=utf-8',
			'X-Request-Id': TEST_REQUEST_ID,
			...headers,
		},
	});

// Relay cuts the connection when a read fails after the answer began: the body breaks off.
const cutAnswer = (): Response =>
	new HttpResponse(
		new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new TextEncoder().encode(CSV));
				controller.error(new TypeError('terminated'));
			},
		}),
		{ headers: { 'Content-Type': 'text/csv; charset=utf-8', ...NAMED } },
	);

function serveList(items: Product[] = [product()]): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) => {
			searches.push(new URL(request.url).search);
			return ok(pageWithTotal(items));
		}),
	);
	return searches;
}

function serveExport(
	answer: () => Response | Promise<Response> = () => csvAnswer(),
): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.EXPORT}`, ({ request }) => {
			searches.push(new URL(request.url).search);
			return answer();
		}),
	);
	return searches;
}

// A saved file's URL is revoked on a timer: a faked one goes with the test rather than firing after it.
function fakeClock(): void {
	vi.useFakeTimers({
		toFake: ['setTimeout', 'clearTimeout', 'Date'],
		shouldAdvanceTime: true,
	});
}

async function renderPage(searchParams?: string) {
	const user = userEvent.setup();
	const rendered = renderWithProviders(<ProductsPage />, { searchParams });
	await screen.findByRole('heading', { name: 'Products', level: 1 });
	return { ...rendered, user };
}

const exportButton = () => screen.getByRole('button', { name: 'Export CSV' });

describe('ProductsPage, Export CSV', () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('WHEN it is pressed under a search and filters THEN it asks for what the list asks for, with no page size or cursor', async () => {
		fakeClock();
		stubDownloads();
		const listed = serveList();
		const exported = serveExport();
		const { user } = await renderPage(
			'?q=mug&enrichment=READY&category=kitchen&priceMin=1000&priceMax=5000',
		);
		await screen.findByRole('table', { name: 'Products' });

		await user.click(exportButton());

		await waitFor(() => expect(exported).toHaveLength(1));
		const asked = new URLSearchParams(listed.at(-1));
		asked.delete('limit');
		expect(exported).toStrictEqual([`?${asked.toString()}`]);
		expect(exported).toStrictEqual([
			'?q=mug&priceMin=1000&priceMax=5000&enrichment=READY&category=kitchen',
		]);
	});

	it('WHEN a price typed is invalid THEN it stays available and asks with the last valid price, the one the list shows', async () => {
		fakeClock();
		stubDownloads();
		serveList();
		const exported = serveExport();
		const { user } = await renderPage('?priceMin=1000');
		await screen.findByRole('table', { name: 'Products' });

		await user.clear(screen.getByRole('textbox', { name: 'Min price' }));
		await user.type(screen.getByRole('textbox', { name: 'Min price' }), '-5');
		await user.keyboard('{Enter}');
		await screen.findByText('“Min price” can’t be below 0.');
		await user.click(exportButton());

		await waitFor(() => expect(exported).toStrictEqual(['?priceMin=1000']));
	});

	it('WHEN Relay answers the file THEN all of it is saved under the name Relay gives, the confirmation names it, and its URL is revoked later', async () => {
		fakeClock();
		const downloads = stubDownloads();
		const success = vi.spyOn(toast, 'success');
		serveList();
		serveExport();
		const { user } = await renderPage();

		await user.click(exportButton());

		await waitFor(() =>
			expect(success).toHaveBeenCalledExactlyOnceWith(
				'Exported products-2026-12-21.csv.',
			),
		);
		expect(downloads.saved).toStrictEqual([
			{ name: 'products-2026-12-21.csv', url: downloads.made()[0] },
		]);
		expect(await downloads.savedText(downloads.saved[0])).toBe(CSV);
		expect(downloads.revoked).toStrictEqual([]);
		await act(() => vi.advanceTimersByTimeAsync(SAVED_OBJECT_URL_LIFETIME_MS));
		expect(downloads.revoked).toStrictEqual([downloads.made()[0]]);
		expect(exportButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it("WHEN Relay's file name can't be read THEN the file is saved as products- and the day in UTC", async () => {
		fakeClock();
		vi.setSystemTime(new Date('2026-12-21T23:30:00-05:00'));
		const downloads = stubDownloads();
		serveList();
		serveExport(() => csvAnswer({}));
		const { user } = await renderPage();

		await user.click(exportButton());

		await waitFor(() => expect(downloads.saved).toHaveLength(1));
		expect(downloads.saved[0].name).toBe('products-2026-12-22.csv');
	});

	it('WHEN the file is on its way THEN the button reads Exporting…, busy and unavailable, the status reads it out, and a double press asks once', async () => {
		fakeClock();
		const downloads = stubDownloads();
		const live = watchLiveRegions();
		const held = deferred();
		serveList();
		const exported = serveExport(async () => {
			await held.promise;
			return csvAnswer();
		});
		const { user } = await renderPage();

		await user.dblClick(exportButton());

		const busy = await screen.findByRole('button', { name: 'Exporting…' });
		expect(busy).toHaveAttribute('aria-busy', 'true');
		expect(busy).toHaveAttribute('aria-disabled', 'true');
		const status = screen
			.getAllByRole('status')
			.find((region) => region.textContent === 'Exporting…');
		if (status === undefined) throw new Error('Exporting… is never read out');
		live.expectReadOut(status, 'Exporting…');
		await user.click(busy);
		held.resolve();

		await waitFor(() => expect(downloads.saved).toHaveLength(1));
		expect(exported).toHaveLength(1);
		expect(exportButton()).toHaveAttribute('aria-busy', 'false');
	});

	it('WHEN Relay asks to wait THEN nothing is saved, the wait counts down beside the button, which asks nothing until it ends, and its end is read out', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		const downloads = stubDownloads();
		const error = vi.spyOn(toast, 'error');
		serveList();
		const exported = serveExport(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '30' },
			}),
		);
		const user = userEvent.setup();
		renderWithProviders(<ProductsPage />);
		await screen.findByRole('table', { name: 'Products' });

		await user.click(exportButton());

		const timer = await screen.findByRole('timer');
		expect(timer).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(exportButton()).toHaveAttribute('aria-disabled', 'true');
		expect(exportButton()).toHaveAccessibleDescription(
			'Too many requests — try again in 30 s.',
		);
		expect(
			screen
				.getAllByRole('status')
				.some(
					(region) =>
						region.textContent === 'Too many requests — try again in 30 s.',
				),
		).toBe(true);
		await user.click(exportButton());
		await waitForCountdown();
		act(() => vi.advanceTimersByTime(10_000));
		expect(timer).toHaveTextContent('Too many requests — try again in 20 s.');

		act(() => vi.advanceTimersByTime(20_000));

		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(exportButton()).toHaveAttribute('aria-disabled', 'false');
		expect(
			screen
				.getAllByRole('status')
				.some((region) => region.textContent === 'You can try again now.'),
		).toBe(true);
		expect(exported).toHaveLength(1);
		expect(downloads.saved).toStrictEqual([]);
		expect(error).not.toHaveBeenCalled();
	});

	it('WHEN Relay answers an error THEN nothing is saved, the shared copy is shown with its reference, and the button can be pressed again', async () => {
		const downloads = stubDownloads();
		const error = vi.spyOn(toast, 'error');
		serveList();
		serveExport(() => fail(500, 'INTERNAL_ERROR', 'Internal server error'));
		const { user } = await renderPage();

		await user.click(exportButton());

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				`Something went wrong. Reference: ${TEST_REQUEST_ID}`,
			),
		);
		expect(downloads.made()).toStrictEqual([]);
		expect(downloads.saved).toStrictEqual([]);
		await waitFor(() =>
			expect(exportButton()).toHaveAttribute('aria-disabled', 'false'),
		);
	});

	it.each([
		[
			'too many requests with no wait',
			() => fail(429, 'TOO_MANY_REQUESTS', 'Too many requests'),
			'Too many requests — try again shortly.',
		],
		[
			'a failure that is not JSON',
			() =>
				new HttpResponse('<html>Bad gateway</html>', {
					status: 502,
					headers: { 'Content-Type': 'text/html' },
				}),
			'Something went wrong. Please try again.',
		],
	])(
		'WHEN Relay answers %s THEN nothing is saved, its copy is shown once, nothing counts down, and the button can be pressed again',
		async (_, answer, message) => {
			const downloads = stubDownloads();
			const error = vi.spyOn(toast, 'error');
			serveList();
			serveExport(answer);
			const { user } = await renderPage();

			await user.click(exportButton());

			await waitFor(() =>
				expect(error).toHaveBeenCalledExactlyOnceWith(message),
			);
			expect(downloads.saved).toStrictEqual([]);
			expect(screen.queryByRole('timer')).not.toBeInTheDocument();
			await waitFor(() =>
				expect(exportButton()).toHaveAttribute('aria-disabled', 'false'),
			);
		},
	);

	it('WHEN the file breaks off part-way THEN nothing is saved, and the export is said to have stopped before its end', async () => {
		const downloads = stubDownloads();
		const error = vi.spyOn(toast, 'error');
		serveList();
		serveExport(cutAnswer);
		const { user } = await renderPage();

		await user.click(exportButton());

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				'The export stopped before its end, so no file was saved. Try again.',
			),
		);
		expect(downloads.made()).toStrictEqual([]);
		expect(downloads.saved).toStrictEqual([]);
	});

	it("WHEN Relay can't be reached THEN nothing is saved, and the connection copy is shown once", async () => {
		const downloads = stubDownloads();
		const error = vi.spyOn(toast, 'error');
		serveList();
		serveExport(() => HttpResponse.error());
		const { user } = await renderPage();

		await user.click(exportButton());

		await waitFor(() => expect(error).toHaveBeenCalledOnce());
		expect(error.mock.calls[0][0]).toBe(
			"Can't reach Relay. Check your connection.",
		);
		expect(downloads.saved).toStrictEqual([]);
	});

	it.each([
		['the catalogue is empty', undefined],
		['nothing matches the search and filters', '?q=zzz&category=toys'],
	])(
		'WHEN %s THEN it is unavailable, says there is nothing to export, and a press asks nothing',
		async (_, searchParams) => {
			serveList([]);
			const exported = serveExport();
			const { user } = await renderPage(searchParams);

			await waitFor(() =>
				expect(exportButton()).toHaveAttribute('aria-disabled', 'true'),
			);
			expect(exportButton()).toHaveAccessibleDescription(
				'No products to export.',
			);
			await user.click(exportButton());

			expect(exported).toStrictEqual([]);
		},
	);
});
