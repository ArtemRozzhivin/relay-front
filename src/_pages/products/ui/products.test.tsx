import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Pipeline } from '@/entities/pipeline';
import type { Product, ProductImage } from '@/entities/product';

import { api } from '@/shared/api';
import {
	apiUrl,
	fail,
	ok,
	page,
	pageWithTotal,
	server,
} from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { deferred } from '@/__tests__/async';
import {
	fakeUuid,
	job,
	pipeline,
	product,
	productEnrichment,
} from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { IMAGE_EXPIRY_REFETCH_GAP_MS } from '../config';
import { ProductsPage } from './products';

const BUCKET = 'https://example-bucket.s3.eu-central-1.amazonaws.com';

const signedImage = (productId: string, signature: string): ProductImage => {
	const link = (size: string) =>
		`${BUCKET}/products/${productId}/${size}.webp?X-Amz-Signature=${signature}`;
	return {
		status: 'READY',
		thumb: link('thumb'),
		medium: link('medium'),
		large: link('large'),
	};
};

type Answer =
	| { items: Product[]; next?: undefined; total?: number }
	| { items: Product[]; next: string; total: number };

function serveProducts(
	answer: (request: number) => Answer | Promise<Answer> = () => ({
		items: [product()],
	}),
): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, async ({ request }) => {
			searches.push(new URL(request.url).search);
			const {
				items,
				next = null,
				total = items.length,
			} = await answer(searches.length);
			return ok(pageWithTotal(items, next, total));
		}),
	);
	return searches;
}

function serveCurrentPipeline(current: Pipeline): void {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () =>
			ok(
				page([
					job({
						type: 'import.csv',
						status: 'SUCCEEDED',
						pipelineId: current.id,
					}),
				]),
			),
		),
		http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(current.id)}`, () =>
			ok(current),
		),
	);
}

function renderPage() {
	const user = userEvent.setup();
	return { ...renderWithProviders(<ProductsPage />), user };
}

const table = () => screen.findByRole('table', { name: 'Products' });

const rowsOf = (found: HTMLElement) =>
	within(found).getAllByRole('row').slice(1);

const thumbnails = (): HTMLImageElement[] =>
	Array.from(document.querySelectorAll<HTMLImageElement>('tbody img'));

const failToLoad = (images: HTMLImageElement[]) =>
	act(() => {
		for (const image of images) image.dispatchEvent(new Event('error'));
	});

describe('ProductsPage', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN the page opens THEN it asks for one page of 100 products, with no other parameter, and shows the columns (PROD-01, PROD-02)', async () => {
		const searches = serveProducts();

		renderPage();

		const found = await table();
		expect(searches).toStrictEqual(['?limit=100']);
		expect(
			within(found)
				.getAllByRole('columnheader')
				.map((header) => header.textContent),
		).toStrictEqual([
			'Image',
			'SKU',
			'Name',
			'Price',
			'Category and tags',
			'Image status',
		]);
		const [row] = rowsOf(found);
		expect(row).toHaveTextContent('SKU-001');
		expect(row).toHaveTextContent('Trail Runner 2');
		expect(row).toHaveTextContent('€89.99');
		expect(row).toHaveTextContent('Footwear');
		expect(row).toHaveTextContent('running');
		expect(row).toHaveTextContent('Ready');
	});

	it('WHEN Load more is pressed THEN the next page is asked with the cursor and added under the first (PROD-01)', async () => {
		const searches = serveProducts((request) =>
			request === 1
				? { items: [product({ sku: 'A-1' })], next: 'cursor-2', total: 2 }
				: { items: [product({ sku: 'B-2' })], total: 2 },
		);
		const { user } = renderPage();
		await table();

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(async () => expect(rowsOf(await table())).toHaveLength(2));
		expect(searches).toStrictEqual([
			'?limit=100',
			'?limit=100&cursor=cursor-2',
		]);
		expect(
			screen.queryByRole('button', { name: 'Load more' }),
		).not.toBeInTheDocument();
	});

	it('WHEN Load more is pressed while a live update asks the products again THEN the next page is asked once that answer is in (PROD-01)', async () => {
		const refetched = deferred();
		const searches = serveProducts(async (request) => {
			if (request === 2) await refetched.promise;
			return request <= 2
				? { items: [product({ sku: 'A-1' })], next: 'cursor-2', total: 2 }
				: { items: [product({ sku: 'B-2' })], total: 2 };
		});
		const { user, store } = renderPage();
		await table();

		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]),
			);
		});
		await waitFor(() => expect(searches).toHaveLength(2));
		const loadMore = screen.getByRole('button', { name: 'Load more' });
		await waitFor(() => expect(loadMore).toHaveAttribute('aria-busy', 'true'));
		await user.click(loadMore);
		expect(searches).toHaveLength(2);
		refetched.resolve();

		await waitFor(async () => expect(rowsOf(await table())).toHaveLength(2));
		expect(searches).toStrictEqual([
			'?limit=100',
			'?limit=100',
			'?limit=100&cursor=cursor-2',
		]);
	});

	it('WHEN the account has no products THEN the empty state links to the import (PROD-10)', async () => {
		serveProducts(() => ({ items: [] }));

		renderPage();

		expect(await screen.findByText('No products yet')).toBeInTheDocument();
		expect(
			screen.getByRole('link', { name: 'Import your first CSV' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
	});

	it('WHEN the filter is typed in THEN it is labelled with the loaded count, narrows the loaded rows and sends no request (PROD-12, M4)', async () => {
		const searches = serveProducts(() => ({
			items: [
				product({ sku: 'MUG-01', name: 'Stoneware mug' }),
				product({ sku: 'SHOE-07', name: 'Trail Runner 2' }),
				product({ sku: 'LAMP-3', name: 'Desk lamp' }),
			],
			next: 'cursor-2',
			total: 4,
		}));
		const { user } = renderPage();
		await table();

		const filter = screen.getByRole('searchbox', {
			name: 'Filter the 3 loaded products',
		});
		await user.type(filter, 'mug');

		const rows = rowsOf(await table());
		expect(rows).toHaveLength(1);
		expect(rows[0]).toHaveTextContent('Stoneware mug');
		expect(
			screen.getByText('1 of the 3 loaded products matches.'),
		).toBeInTheDocument();
		expect(searches).toStrictEqual(['?limit=100']);
	});

	it('WHEN no loaded product matches the filter THEN it says so and Clear filter shows every row again (PROD-12)', async () => {
		serveProducts(() => ({
			items: [product({ sku: 'MUG-01' }), product({ sku: 'SHOE-07' })],
		}));
		const { user } = renderPage();
		await table();

		await user.type(screen.getByRole('searchbox'), 'teapot');

		expect(
			screen.getByText('No loaded product matches “teapot”'),
		).toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();

		await user.click(screen.getByRole('button', { name: 'Clear filter' }));

		expect(rowsOf(await table())).toHaveLength(2);
		expect(screen.getByRole('searchbox')).toHaveValue('');
	});

	it('WHEN a row is opened THEN a dialog shows the medium image, a link to the large one, the description and the reasons as text (PROD-13, PROD-04)', async () => {
		const opened = product({
			name: 'Stoneware mug',
			description: 'Holds 350 ml.',
			enrichment: {
				status: 'FAILED',
				error: 'The reply left this product out',
			},
		});
		serveProducts(() => ({ items: [opened] }));
		const { user } = renderPage();
		await table();

		await user.click(screen.getByRole('button', { name: 'Stoneware mug' }));

		const dialog = await screen.findByRole('dialog', { name: 'Stoneware mug' });
		const image = opened.image?.status === 'READY' ? opened.image : null;
		expect(
			within(dialog).getByRole('img', { name: 'Stoneware mug' }),
		).toHaveAttribute('src', image?.medium);
		expect(
			within(dialog).getByRole('link', {
				name: 'Open the large image (opens in a new tab)',
			}),
		).toHaveAttribute('href', image?.large);
		expect(
			within(dialog)
				.getAllByRole('term')
				.map((term) => term.textContent),
		).toStrictEqual([
			'SKU',
			'Price',
			'Category and tags',
			'Image',
			'Description',
		]);
		expect(within(dialog).getByText('Holds 350 ml.')).toBeInTheDocument();
		expect(
			within(dialog).getByText('The reply left this product out'),
		).toBeInTheDocument();
		expect(dialog.innerHTML).not.toContain(opened.imageUrl);
	});

	it('WHEN a refetch pushes the open product onto the next page THEN its dialog stays open, and once closed Load more does not open it again', async () => {
		const first = product({ sku: 'A-002', name: 'Stoneware mug' });
		const opened = product({ sku: 'B-001', name: 'Desk lamp' });
		const imported = product({ sku: 'A-001', name: 'Glass cup' });
		let isImported = false;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) => {
				if (!isImported) return ok(pageWithTotal([first, opened]));
				return new URL(request.url).searchParams.has('cursor')
					? ok(pageWithTotal([opened], null, 3))
					: ok(pageWithTotal([imported, first], 'cursor-2', 3));
			}),
		);
		const { user, store } = renderPage();
		await table();
		await user.click(screen.getByRole('button', { name: 'Desk lamp' }));
		await screen.findByRole('dialog', { name: 'Desk lamp' });

		isImported = true;
		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]),
			);
		});

		expect(await screen.findByText('Glass cup')).toBeInTheDocument();
		expect(
			screen.getByRole('dialog', { name: 'Desk lamp' }),
		).toBeInTheDocument();

		await user.keyboard('{Escape}');
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(async () => expect(rowsOf(await table())).toHaveLength(3));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('WHEN a row is clicked outside its buttons THEN its dialog opens too', async () => {
		serveProducts(() => ({ items: [product({ name: 'Desk lamp' })] }));
		const { user } = renderPage();
		const [row] = rowsOf(await table());

		await user.click(within(row).getByText('SKU-001'));

		expect(
			await screen.findByRole('dialog', { name: 'Desk lamp' }),
		).toBeInTheDocument();
	});

	it('WHEN a row is Ctrl-clicked outside its buttons THEN its dialog opens here, as the product has no page', async () => {
		const opened = vi.spyOn(window, 'open').mockReturnValue(null);
		serveProducts(() => ({ items: [product({ name: 'Desk lamp' })] }));
		renderPage();
		const [row] = rowsOf(await table());

		fireEvent.click(within(row).getByText('SKU-001'), { ctrlKey: true });

		expect(
			await screen.findByRole('dialog', { name: 'Desk lamp' }),
		).toBeInTheDocument();
		expect(opened).not.toHaveBeenCalled();
		opened.mockRestore();
	});

	it('WHEN the click ends a text selection in the row THEN the product is not opened', async () => {
		serveProducts(() => ({ items: [product({ name: 'Desk lamp' })] }));
		renderPage();
		const [row] = rowsOf(await table());
		const selection = vi
			.spyOn(window, 'getSelection')
			.mockReturnValue({ isCollapsed: false } as Selection);

		fireEvent.click(within(row).getByText('SKU-001'));

		selection.mockRestore();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('WHEN a status with a reason is tapped THEN the dialog opens, and the name is the row’s only control', async () => {
		serveProducts(() => ({
			items: [
				product({
					name: 'Desk lamp',
					image: { status: 'FAILED', error: 'The server answered 404' },
					enrichment: productEnrichment('FAILED'),
				}),
			],
		}));
		const { user } = renderPage();
		const [row] = rowsOf(await table());

		expect(
			Array.from(row.querySelectorAll('a, button, [tabindex]')),
		).toStrictEqual([within(row).getByRole('button', { name: 'Desk lamp' })]);

		await user.click(within(row).getByText('Image failed'));

		expect(
			await screen.findByRole('dialog', { name: 'Desk lamp' }),
		).toBeInTheDocument();
	});

	it('WHEN the current pipeline is running THEN a pending image reads "Processing" (PROD-15, PROD-04)', async () => {
		serveCurrentPipeline(pipeline({ status: 'RUNNING' }));
		serveProducts(() => ({
			items: [product({ image: { status: 'PENDING' } })],
		}));

		renderPage();

		const [row] = rowsOf(await table());
		expect(await within(row).findByText('Processing')).toBeInTheDocument();
	});

	it('WHEN the current pipeline finished but a retried image batch still waits THEN a pending image reads "Processing" (PROD-15, PIPE-14)', async () => {
		serveCurrentPipeline(
			pipeline({
				status: 'COMPLETED_WITH_ERRORS',
				jobs: {
					'import.csv': { SUCCEEDED: 1 },
					'image.process': { SUCCEEDED: 2, QUEUED: 1 },
				},
			}),
		);
		serveProducts(() => ({
			items: [product({ image: { status: 'PENDING' } })],
		}));

		renderPage();

		const [row] = rowsOf(await table());
		expect(await within(row).findByText('Processing')).toBeInTheDocument();
	});

	it('WHEN there is no current pipeline THEN a pending image reads "Not processed" (PROD-04)', async () => {
		serveProducts(() => ({
			items: [product({ image: { status: 'PENDING' } })],
		}));

		renderPage();

		const [row] = rowsOf(await table());
		expect(within(row).getByText('Not processed')).toBeInTheDocument();
	});

	it('WHEN a loaded product failed or is pending THEN the page explains when they are tried again (PROD-14)', async () => {
		serveProducts(() => ({
			items: [
				product({
					image: { status: 'FAILED', error: 'The server answered 404' },
				}),
				product({ enrichment: productEnrichment('PENDING') }),
			],
		}));

		renderPage();

		await table();
		expect(
			screen.getByText(/tried again only by the next import/),
		).toBeInTheDocument();
		expect(screen.getByText(/can also mean out of date/)).toBeInTheDocument();
	});

	it('WHEN live data shows or hides the explainer THEN it sits under the list and Load more, so no row moves', async () => {
		serveProducts(() => ({
			items: [
				product({
					image: { status: 'FAILED', error: 'The server answered 404' },
				}),
			],
			next: 'cursor-2',
			total: 2,
		}));

		renderPage();

		const found = await table();
		const explainer = screen.getByText(/tried again only by the next import/);
		const loadMore = screen.getByRole('button', { name: 'Load more' });
		expect(found.compareDocumentPosition(explainer)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
		expect(loadMore.compareDocumentPosition(explainer)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
	});

	it('WHEN every loaded product is ready THEN no explainer shows', async () => {
		serveProducts();

		renderPage();

		await table();
		expect(
			screen.queryByText(/tried again only by the next import/),
		).not.toBeInTheDocument();
		expect(
			screen.queryByText(/can also mean out of date/),
		).not.toBeInTheDocument();
	});

	it('WHEN the first page fails THEN the error shows with Retry, which asks again', async () => {
		let failed = false;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () => {
				if (failed) return ok(pageWithTotal([product()]));
				failed = true;
				return new Response(null, { status: 503 });
			}),
		);
		const { user } = renderPage();

		await user.click(await screen.findByRole('button', { name: 'Retry' }));

		expect(await table()).toBeInTheDocument();
	});

	it('WHEN the first page answers 429 with Retry-After THEN the wait counts down and Retry does nothing until it ends (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		let asked = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () => {
				asked += 1;
				return fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '30' },
				});
			}),
		);
		renderPage();

		const alert = await screen.findByRole('alert');
		const retry = within(alert).getByRole('button', { name: 'Retry' });
		expect(alert).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(retry).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(retry);

		act(() => vi.advanceTimersByTime(30_000));
		expect(alert).toHaveTextContent('Too many requests — try again shortly.');
		expect(retry).toHaveAttribute('aria-disabled', 'false');
		expect(asked).toBe(1);
	});

	it('WHEN Load more answers 429 with Retry-After THEN the rows stay and the wait counts down under them with Retry disabled (X-429-01)', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) =>
				new URL(request.url).searchParams.has('cursor')
					? fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
							headers: { 'Retry-After': '50' },
						})
					: ok(pageWithTotal([product()], 'next', 2)),
			),
		);
		renderPage();
		await table();

		fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Too many requests — try again in 50 s.');
		expect(
			within(alert).getByRole('button', { name: 'Retry' }),
		).toHaveAttribute('aria-disabled', 'true');
		expect(await table()).toBeInTheDocument();
	});
});

describe('ProductsPage expired image links', () => {
	const START = new Date('2026-12-08T10:00:00.000Z').getTime();

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
		vi.setSystemTime(START);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	// Inside act, so the answers' re-renders are flushed; vi.waitFor also moves the fake clock.
	const waitUntil = (check: () => void) =>
		act(async () => {
			await vi.waitFor(check);
		});

	const advance = (ms: number) =>
		act(async () => {
			await vi.advanceTimersByTimeAsync(ms);
		});

	// Every answer re-signs every link, as the API does on each GET.
	function serveSignedProducts(
		count: number,
		hold: (request: number) => Promise<void> = async () => {},
	): number[] {
		const ids = Array.from({ length: count }, () => fakeUuid());
		const requestedAt: number[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, async () => {
				requestedAt.push(Date.now() - START);
				const request = requestedAt.length;
				await hold(request);
				return ok(
					pageWithTotal(
						ids.map((id) =>
							product({ id, image: signedImage(id, `sig-${request}`) }),
						),
					),
				);
			}),
		);
		return requestedAt;
	}

	it('WHEN 20 thumbnails fail to load at once THEN the list is fetched again once, and a failure after that refetch settles fetches it again once the 60 s gap ends (PROD-09, R17)', async () => {
		const refetchAnswer = deferred();
		const requestedAt = serveSignedProducts(20, (request) =>
			request === 2 ? refetchAnswer.promise : Promise.resolve(),
		);
		renderWithProviders(<ProductsPage />);
		await waitUntil(() => expect(thumbnails()).toHaveLength(20));
		const firstRefetchAt = Date.now() - START;

		failToLoad(thumbnails());

		await waitUntil(() => expect(requestedAt).toHaveLength(2));
		expect(thumbnails()).toHaveLength(0);
		refetchAnswer.resolve();
		await waitUntil(() => expect(thumbnails()).toHaveLength(20));
		expect(thumbnails()[0].src).toContain('sig-2');
		expect(requestedAt).toHaveLength(2);

		failToLoad(thumbnails().slice(0, 1));
		const gapEnd = firstRefetchAt + IMAGE_EXPIRY_REFETCH_GAP_MS;
		await advance(gapEnd - 1 - (Date.now() - START));
		expect(requestedAt).toHaveLength(2);

		await advance(1);
		await waitUntil(() => expect(requestedAt).toHaveLength(3));
		expect(requestedAt[2]).toBeGreaterThanOrEqual(gapEnd);
		await waitUntil(() => expect(thumbnails()[0].src).toContain('sig-3'));
	});

	it('WHEN a READY image keeps failing after every refetch THEN the list is refetched at most once per 60 s', async () => {
		const requestedAt = serveSignedProducts(1);
		renderWithProviders(<ProductsPage />);
		await waitUntil(() => expect(thumbnails()).toHaveLength(1));
		const firstFailure = Date.now() - START;

		for (let tick = 0; tick < 24; tick += 1) {
			failToLoad(thumbnails());
			await advance(10_000);
		}

		expect(requestedAt.slice(1)).toStrictEqual(
			[0, 1, 2, 3, 4].map(
				(gaps) => firstFailure + gaps * IMAGE_EXPIRY_REFETCH_GAP_MS,
			),
		);
	});
});
