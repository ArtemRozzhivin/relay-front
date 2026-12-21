import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type Mock,
	vi,
} from 'vitest';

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

import { deferred, waitForCountdown } from '@/__tests__/async';
import {
	fakeUuid,
	job,
	pipeline,
	product,
	productEnrichment,
} from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import {
	IMAGE_EXPIRY_REFETCH_GAP_MS,
	PRODUCTS_SEARCH_DELAY_MS,
} from '../config';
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
	answer: (request: number, url: URL) => Answer | Promise<Answer> = () => ({
		items: [product()],
	}),
): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, async ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const {
				items,
				next = null,
				total = items.length,
			} = await answer(searches.length, url);
			return ok(pageWithTotal(items, next, total));
		}),
	);
	return searches;
}

const MUG = product({ sku: 'MUG-01', name: 'Stoneware mug' });
const SHOE = product({ sku: 'SHOE-07', name: 'Trail Runner 2' });
const LAMP = product({ sku: 'LAMP-3', name: 'Desk lamp' });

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

function renderPage(searchParams?: string) {
	const user = userEvent.setup();
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	return {
		...renderWithProviders(<ProductsPage />, { searchParams, onUrlUpdate }),
		user,
		onUrlUpdate,
	};
}

const lastUrl = (onUrlUpdate: Mock<OnUrlUpdateFunction>): URLSearchParams =>
	onUrlUpdate.mock.lastCall?.[0].searchParams ?? new URLSearchParams();

const table = () => screen.findByRole('table', { name: 'Products' });

const searchBox = () =>
	screen.getByRole('searchbox', { name: 'Search by SKU or name' });

const selectAllBox = () =>
	screen.getByRole('checkbox', { name: 'Select all products shown' });

const priceBox = (name: 'Min price' | 'Max price') =>
	screen.getByRole('textbox', { name });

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
		).toStrictEqual(['', 'Product', 'Price', 'AI enrichment', 'Image']);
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

	it('WHEN the list loads THEN the catalogue’s total shows under the search (PROD-12)', async () => {
		serveProducts(() => ({
			items: [MUG, SHOE],
			next: 'cursor-2',
			total: 1240,
		}));

		renderPage();

		await table();
		expect(screen.getByText('1,240 products')).toHaveAttribute(
			'role',
			'status',
		);
		expect(searchBox()).toHaveValue('');
	});

	it('WHEN a search is typed THEN one request asks for it as q once typing pauses, the address keeps it, and the rows and count are its matches (PROD-12)', async () => {
		const searches = serveProducts((_, url) =>
			url.searchParams.has('q')
				? { items: [MUG], next: 'cursor-2', total: 12 }
				: { items: [LAMP, MUG, SHOE], next: 'cursor-2', total: 1240 },
		);
		const { user, onUrlUpdate } = renderPage();
		await table();

		await user.type(searchBox(), 'mug');

		expect(await screen.findByText('12 match')).toHaveAttribute(
			'role',
			'status',
		);
		const rows = rowsOf(await table());
		expect(rows).toHaveLength(1);
		expect(rows[0]).toHaveTextContent('Stoneware mug');
		expect(searches).toStrictEqual(['?limit=100', '?limit=100&q=mug']);
		await waitFor(() => expect(lastUrl(onUrlUpdate).get('q')).toBe('mug'));
	});

	it('WHEN a search is on its way THEN the rows shown stay, dimmed and marked busy, screen readers hear it load, and the count keeps its place, dimmed and busy, until its matches come', async () => {
		const answer = deferred();
		serveProducts(async (_, url) => {
			if (!url.searchParams.has('q')) return { items: [LAMP, MUG], total: 2 };
			await answer.promise;
			return { items: [MUG], total: 1 };
		});
		const { user } = renderPage();
		await table();
		const count = screen.getByText('2 products');

		await user.type(searchBox(), 'mug');

		expect(await screen.findByText('Loading products…')).toHaveAttribute(
			'role',
			'status',
		);
		const shown = await table();
		expect(rowsOf(shown)).toHaveLength(2);
		expect(shown.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true');
		expect(count).toHaveTextContent('2 products');
		expect(count).toHaveAttribute('aria-busy', 'true');
		expect(count).toHaveClass('opacity-60');

		answer.resolve();

		expect(await screen.findByText('1 matches')).toBe(count);
		expect(count).toHaveAttribute('aria-busy', 'false');
		const found = await table();
		expect(rowsOf(found)).toHaveLength(1);
		expect(found.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'false');
		expect(screen.queryByText('Loading products…')).not.toBeInTheDocument();
	});

	it.each([
		['its answer comes', false],
		['it was asked before, so its rows show at once', true],
	])(
		'WHEN a row is focused and the search applies, as %s, THEN focus lands on a control, not the body',
		async (_, isCached) => {
			const CUP = product({ sku: 'CUP-01', name: 'Espresso cup' });
			serveProducts((_request, url) =>
				url.searchParams.has('q')
					? { items: [CUP], total: 1 }
					: { items: [LAMP, MUG], total: 2 },
			);
			const { user } = renderPage();
			await table();
			if (isCached) {
				await user.type(searchBox(), 'cup');
				await screen.findByRole('button', { name: 'Espresso cup' });
				await user.clear(searchBox());
				await screen.findByRole('button', { name: 'Desk lamp' });
			}

			await user.type(searchBox(), 'cup');
			act(() => screen.getByRole('button', { name: 'Desk lamp' }).focus());

			await screen.findByRole('button', { name: 'Espresso cup' });
			await waitFor(() => expect(selectAllBox()).toHaveFocus());
		},
	);

	it('WHEN the field holds focus and the account turns out to have no products THEN focus stays where the field was, and Tab reaches the import', async () => {
		const answer = deferred();
		serveProducts(async () => {
			await answer.promise;
			return { items: [], total: 0 };
		});
		const { user } = renderPage();
		await user.click(searchBox());

		answer.resolve();

		await screen.findByText('No products yet');
		const importLink = screen.getByRole('link', {
			name: 'Import your first CSV',
		});
		await waitFor(() => expect(document.activeElement).not.toBe(document.body));
		expect(document.activeElement).toContainElement(importLink);
		await user.tab();
		expect(importLink).toHaveFocus();
	});

	it('WHEN one product matches THEN the count reads in the singular', async () => {
		serveProducts(() => ({ items: [MUG], total: 1 }));

		renderPage('?q=mug');

		expect(await screen.findByText('1 matches')).toBeInTheDocument();
	});

	it('WHEN Load more is pressed during a search THEN the next page asks with the same q and the cursor (PROD-01)', async () => {
		const searches = serveProducts((request) =>
			request === 1
				? { items: [MUG], next: 'cursor-2', total: 2 }
				: { items: [product({ sku: 'MUG-02', name: 'Glass mug' })], total: 2 },
		);
		const { user } = renderPage('?q=mug');
		await table();

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(async () => expect(rowsOf(await table())).toHaveLength(2));
		expect(searches).toStrictEqual([
			'?limit=100&q=mug',
			'?limit=100&q=mug&cursor=cursor-2',
		]);
	});

	it('WHEN no product matches the search THEN it says so, and Clear search empties the field, puts focus in it and shows the full list again (PROD-12)', async () => {
		serveProducts((_, url) =>
			url.searchParams.has('q')
				? { items: [], total: 0 }
				: { items: [MUG, SHOE], total: 2 },
		);
		const { user, onUrlUpdate } = renderPage();
		await table();

		await user.type(searchBox(), 'teapot');

		expect(
			await screen.findByText('No product matches “teapot”'),
		).toBeInTheDocument();
		expect(
			screen.getByText(
				'The search looks at SKUs and names, not categories or tags.',
			),
		).toBeInTheDocument();
		expect(screen.getByText('None match')).toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();

		await user.click(screen.getByRole('button', { name: 'Clear search' }));

		expect(rowsOf(await table())).toHaveLength(2);
		expect(searchBox()).toHaveValue('');
		expect(searchBox()).toHaveFocus();
		expect(screen.getByText('2 products')).toBeInTheDocument();
		await waitFor(() => expect(lastUrl(onUrlUpdate).has('q')).toBe(false));
	});

	it('WHEN the search is emptied by typing THEN the full list and its total show again, and q is never sent empty or blank', async () => {
		const searches = serveProducts((_, url) =>
			url.searchParams.has('q')
				? { items: [MUG], total: 1 }
				: { items: [LAMP, MUG, SHOE], total: 3 },
		);
		const { user } = renderPage();
		await table();
		await user.type(searchBox(), 'mug');
		await screen.findByText('1 matches');

		await user.clear(searchBox());
		await user.type(searchBox(), '   ');

		await waitFor(async () => expect(rowsOf(await table())).toHaveLength(3));
		expect(screen.getByText('3 products')).toBeInTheDocument();
		expect(searchBox()).toHaveValue('   ');
		expect(searches.filter((search) => search.includes('q='))).toStrictEqual([
			'?limit=100&q=mug',
		]);
	});

	it('WHEN the address holds a search THEN the field shows it and the first request asks with it, trimmed', async () => {
		const searches = serveProducts(() => ({ items: [MUG] }));

		renderPage('?q=%20mug%20');

		await table();
		expect(searchBox()).toHaveValue('mug');
		expect(searches).toStrictEqual(['?limit=100&q=mug']);
	});

	it.each([
		['blank', '%20%20'],
		['only NUL', '%00'],
		['only a bidi override and a zero-width space', '%E2%80%AE%E2%80%8B'],
	])(
		'WHEN the address’ search is %s THEN the field is empty and no q is sent',
		async (_, q) => {
			const searches = serveProducts();

			renderPage(`?q=${q}`);

			await table();
			expect(searchBox()).toHaveValue('');
			expect(searches).toStrictEqual(['?limit=100']);
		},
	);

	it('WHEN the address’ search holds NUL or a bidi override THEN they are dropped from the request, the field and the no-match message', async () => {
		const searches = serveProducts(() => ({ items: [], total: 0 }));

		renderPage('?q=%E2%80%AEmug%00');

		expect(
			await screen.findByText('No product matches “mug”'),
		).toBeInTheDocument();
		expect(searchBox()).toHaveValue('mug');
		expect(searches).toStrictEqual(['?limit=100&q=mug']);
	});

	it('WHEN more than 100 characters are pasted THEN the field keeps the first 100, and q asks with those', async () => {
		const searches = serveProducts();
		const { user } = renderPage();
		await table();

		await user.click(searchBox());
		await user.paste(`${'x'.repeat(100)}yz`);

		expect(searchBox()).toHaveValue('x'.repeat(100));
		await waitFor(() => expect(searches).toHaveLength(2));
		expect(new URLSearchParams(searches[1]).get('q')).toBe('x'.repeat(100));
	});

	it('WHEN a live update comes during a search THEN every loaded page of the search is asked again with its q (PROD-11)', async () => {
		const searches = serveProducts((_, url) =>
			url.searchParams.has('cursor')
				? { items: [product({ sku: 'MUG-02', name: 'Glass mug' })], total: 2 }
				: { items: [MUG], next: 'cursor-2', total: 2 },
		);
		const { user, store } = renderPage('?q=mug');
		await table();
		await user.click(screen.getByRole('button', { name: 'Load more' }));
		await waitFor(async () => expect(rowsOf(await table())).toHaveLength(2));

		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]),
			);
		});

		await waitFor(() => expect(searches).toHaveLength(4));
		expect(searches.slice(2)).toStrictEqual([
			'?limit=100&q=mug',
			'?limit=100&q=mug&cursor=cursor-2',
		]);
	});

	it('WHEN a product found by a search is open and a live update changes it THEN its dialog follows the searched list', async () => {
		let name = 'Stoneware mug';
		serveProducts(() => ({ items: [{ ...MUG, name }] }));
		const { user, store } = renderPage('?q=mug');
		await table();
		await user.click(screen.getByRole('button', { name: 'Stoneware mug' }));
		await screen.findByRole('dialog', { name: 'Stoneware mug' });

		name = 'Stoneware mug, large';
		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]),
			);
		});

		expect(
			await screen.findByRole('dialog', { name: 'Stoneware mug, large' }),
		).toBeInTheDocument();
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
		).toStrictEqual(['SKU', 'Price', 'AI enrichment', 'Image']);
		expect(
			within(dialog).getByRole('heading', { name: 'Description' }),
		).toBeInTheDocument();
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

	it('WHEN a status with a reason is tapped THEN the dialog opens, and the box and the name are the row’s only controls', async () => {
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
		).toStrictEqual([
			within(row).getByRole('checkbox', { name: 'Select SKU-001' }),
			within(row).getByRole('button', { name: 'Desk lamp' }),
		]);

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
		await waitForCountdown();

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

describe('ProductsPage filters', () => {
	const select = (name: 'AI enrichment' | 'Category') =>
		screen.getByRole('combobox', { name });

	const shown = (name: 'AI enrichment' | 'Category') =>
		select(name).querySelector('[data-slot="select-value"]')?.textContent;

	async function pick(
		user: ReturnType<typeof userEvent.setup>,
		name: 'AI enrichment' | 'Category',
		option: string,
	): Promise<void> {
		await user.click(select(name));
		await user.click(await screen.findByRole('option', { name: option }));
	}

	const filtered = (url: URL) =>
		['enrichment', 'category', 'priceMin', 'priceMax'].some((name) =>
			url.searchParams.has(name),
		);

	it('WHEN AI enrichment is picked THEN the list asks with it, the address keeps it and the count reads the matches', async () => {
		const searches = serveProducts((_, url) =>
			filtered(url)
				? { items: [MUG], total: 7 }
				: { items: [LAMP, MUG, SHOE], total: 1240 },
		);
		const { user, onUrlUpdate } = renderPage();
		await table();
		expect(screen.getByText('1,240 products')).toBeInTheDocument();

		await pick(user, 'AI enrichment', "Couldn't enrich");

		expect(await screen.findByText('7 match')).toHaveAttribute(
			'role',
			'status',
		);
		expect(rowsOf(await table())).toHaveLength(1);
		expect(searches).toStrictEqual([
			'?limit=100',
			'?limit=100&enrichment=FAILED',
		]);
		await waitFor(() =>
			expect(lastUrl(onUrlUpdate).get('enrichment')).toBe('FAILED'),
		);
	});

	it('WHEN the selects open THEN AI enrichment offers the list’s own labels and Category the 12 categories', async () => {
		serveProducts();
		const { user } = renderPage();
		await table();

		await user.click(select('AI enrichment'));
		expect(
			within(await screen.findByRole('listbox'))
				.getAllByRole('option')
				.map((option) => option.textContent),
		).toStrictEqual(['Any', 'Not enriched yet', 'Enriched', "Couldn't enrich"]);
		await user.keyboard('{Escape}');

		await user.click(select('Category'));
		expect(
			within(await screen.findByRole('listbox'))
				.getAllByRole('option')
				.map((option) => option.textContent),
		).toStrictEqual([
			'Any',
			'Apparel',
			'Footwear',
			'Accessories',
			'Beauty',
			'Home',
			'Kitchen',
			'Electronics',
			'Toys',
			'Sports',
			'Books',
			'Food',
			'Other',
		]);
	});

	it('WHEN a category is picked while AI enrichment reads Not enriched yet THEN AI enrichment turns to Enriched, so the list never asks for a filter that matches nothing', async () => {
		const searches = serveProducts();
		const { user } = renderPage('?enrichment=PENDING');
		await table();

		await pick(user, 'Category', 'Kitchen');

		await waitFor(() => expect(shown('AI enrichment')).toBe('Enriched'));
		expect(shown('Category')).toBe('Kitchen');
		await waitFor(() => expect(searches).toHaveLength(2));
		expect(searches).toStrictEqual([
			'?limit=100&enrichment=PENDING',
			'?limit=100&enrichment=READY&category=kitchen',
		]);
	});

	it.each([
		['Not enriched yet', 'PENDING'],
		["Couldn't enrich", 'FAILED'],
	])(
		'WHEN %s is picked while a category is set THEN the category returns to Any and is not sent',
		async (option, state) => {
			const searches = serveProducts();
			const { user, onUrlUpdate } = renderPage('?category=kitchen');
			await table();

			await pick(user, 'AI enrichment', option);

			await waitFor(() => expect(shown('Category')).toBe('Any'));
			await waitFor(() => expect(searches).toHaveLength(2));
			expect(searches[1]).toBe(`?limit=100&enrichment=${state}`);
			await waitFor(() =>
				expect(lastUrl(onUrlUpdate).toString()).toBe(`enrichment=${state}`),
			);
		},
	);

	it('WHEN the address holds a category beside Couldn’t enrich THEN the category shows as Any and is never sent', async () => {
		const searches = serveProducts();

		renderPage('?enrichment=FAILED&category=kitchen');

		await table();
		expect(shown('AI enrichment')).toBe("Couldn't enrich");
		expect(shown('Category')).toBe('Any');
		expect(searches).toStrictEqual(['?limit=100&enrichment=FAILED']);
	});

	it('WHEN prices are typed THEN once typing pauses one request asks with them in cents, and the address keeps them', async () => {
		const searches = serveProducts();
		const { user, onUrlUpdate } = renderPage();
		await table();

		await user.type(priceBox('Min price'), '49.99');
		await user.type(priceBox('Max price'), '100');

		await waitFor(() =>
			expect(searches.at(-1)).toBe('?limit=100&priceMin=4999&priceMax=10000'),
		);
		expect(searches.filter((search) => search.includes('price'))).toStrictEqual(
			['?limit=100&priceMin=4999', '?limit=100&priceMin=4999&priceMax=10000'],
		);
		await waitFor(() =>
			expect(lastUrl(onUrlUpdate).toString()).toBe(
				'priceMin=4999&priceMax=10000',
			),
		);
	});

	it.each([
		[
			'more than two decimals',
			'49.999',
			'“Min price” needs an amount with at most two decimals, like 49.99.',
		],
		['a negative amount', '-5', '“Min price” can’t be below 0.'],
		[
			'too high an amount',
			'10000000',
			'“Min price” can’t be above 9,999,999.99.',
		],
	])(
		'WHEN the price typed has %s THEN the input shows the error and the list keeps the last valid price',
		async (_, typed, message) => {
			const searches = serveProducts();
			const { user } = renderPage('?priceMin=1000');
			await table();

			await user.clear(priceBox('Min price'));
			await user.type(priceBox('Min price'), typed);
			await user.keyboard('{Enter}');

			const alert = await screen.findByRole('alert');
			expect(alert).toHaveTextContent(message);
			expect(priceBox('Min price')).toHaveAttribute('aria-invalid', 'true');
			expect(priceBox('Min price')).toHaveAccessibleDescription(message);
			await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
			expect(searches).toStrictEqual(['?limit=100&priceMin=1000']);
		},
	);

	it('WHEN the minimum typed is above the maximum THEN both inputs are marked, the range error shows, and the range is never sent', async () => {
		const searches = serveProducts();
		const { user } = renderPage('?priceMax=2000');
		await table();

		await user.type(priceBox('Min price'), '20.01');
		await user.tab();

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('“Min price” can’t be above “Max price”.');
		expect(priceBox('Min price')).toHaveAttribute('aria-invalid', 'true');
		expect(priceBox('Max price')).toHaveAttribute('aria-invalid', 'true');
		await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
		expect(searches).toStrictEqual(['?limit=100&priceMax=2000']);
	});

	it('WHEN the address holds filters THEN the controls show them and the first request asks with them', async () => {
		const searches = serveProducts();

		renderPage('?category=footwear&priceMin=5000');

		await table();
		expect(shown('AI enrichment')).toBe('Any');
		expect(shown('Category')).toBe('Footwear');
		expect(priceBox('Min price')).toHaveValue('50');
		expect(priceBox('Max price')).toHaveValue('');
		expect(searches).toStrictEqual([
			'?limit=100&priceMin=5000&category=footwear',
		]);
	});

	it('WHEN the address holds unknown values or a minimum above the maximum THEN nothing is sent, and the inverted range shows its error', async () => {
		const searches = serveProducts();

		renderPage('?enrichment=DONE&category=garden&priceMin=9000&priceMax=100');

		await table();
		expect(shown('AI enrichment')).toBe('Any');
		expect(shown('Category')).toBe('Any');
		expect(screen.getByRole('alert')).toHaveTextContent(
			'“Min price” can’t be above “Max price”.',
		);
		expect(searches).toStrictEqual(['?limit=100']);
		expect(screen.getByText('1 product')).toBeInTheDocument();
	});

	it('WHEN a filter changes THEN the rows shown stay, dimmed and marked busy, and the count keeps its place, dimmed and busy, until the matches come', async () => {
		const answer = deferred();
		serveProducts(async (_, url) => {
			if (!filtered(url)) return { items: [LAMP, MUG], total: 2 };
			await answer.promise;
			return { items: [MUG], total: 1 };
		});
		const { user } = renderPage();
		await table();
		const count = screen.getByText('2 products');

		await pick(user, 'Category', 'Kitchen');

		expect(await screen.findByText('Loading products…')).toBeInTheDocument();
		const shown = await table();
		expect(rowsOf(shown)).toHaveLength(2);
		expect(shown.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true');
		expect(count).toHaveTextContent('2 products');
		expect(count).toHaveAttribute('aria-busy', 'true');

		answer.resolve();

		expect(await screen.findByText('1 matches')).toBe(count);
		expect(count).toHaveAttribute('aria-busy', 'false');
		expect(rowsOf(await table())).toHaveLength(1);
	});

	it('WHEN a row is focused and a filter leaves it out THEN focus lands on a control, not the body', async () => {
		serveProducts((_, url) =>
			url.searchParams.has('priceMin')
				? { items: [SHOE], total: 1 }
				: { items: [LAMP, MUG], total: 2 },
		);
		const { user } = renderPage();
		await table();

		await user.type(priceBox('Min price'), '5');
		act(() => screen.getByRole('button', { name: 'Desk lamp' }).focus());

		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Desk lamp' }),
			).not.toBeInTheDocument(),
		);
		await waitFor(() => expect(document.activeElement).not.toBe(document.body));
		expect(document.activeElement).toBe(selectAllBox());
	});

	it('WHEN Load more is pressed under filters THEN the next page asks with the same filters and the cursor', async () => {
		const searches = serveProducts((request) =>
			request === 1
				? { items: [MUG], next: 'cursor-2', total: 2 }
				: { items: [SHOE], total: 2 },
		);
		const { user } = renderPage('?enrichment=READY&priceMax=9999');
		await table();

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(async () => expect(rowsOf(await table())).toHaveLength(2));
		expect(searches).toStrictEqual([
			'?limit=100&priceMax=9999&enrichment=READY',
			'?limit=100&priceMax=9999&enrichment=READY&cursor=cursor-2',
		]);
	});

	it('WHEN a live update comes while filtered THEN the list is asked again with its filters (PROD-11)', async () => {
		const searches = serveProducts();
		const { store } = renderPage('?category=books');
		await table();

		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]),
			);
		});

		await waitFor(() => expect(searches).toHaveLength(2));
		expect(searches).toStrictEqual([
			'?limit=100&category=books',
			'?limit=100&category=books',
		]);
	});

	it('WHEN no product matches the filters THEN it says so, and Clear filters empties them, puts focus in the search and shows the full list', async () => {
		serveProducts((_, url) =>
			filtered(url)
				? { items: [], total: 0 }
				: { items: [MUG, SHOE], total: 2 },
		);
		const { user, onUrlUpdate } = renderPage('?enrichment=FAILED&priceMin=100');
		await screen.findByText('No products match these filters');
		expect(
			screen.getByText(
				'Try another price, AI enrichment or category, or clear the filters.',
			),
		).toBeInTheDocument();
		expect(screen.getByText('None match')).toBeInTheDocument();

		const [, clear] = screen.getAllByRole('button', { name: 'Clear filters' });
		await user.click(clear);

		expect(rowsOf(await table())).toHaveLength(2);
		expect(searchBox()).toHaveFocus();
		expect(shown('AI enrichment')).toBe('Any');
		expect(priceBox('Min price')).toHaveValue('');
		expect(screen.getByText('2 products')).toBeInTheDocument();
		await waitFor(() => expect(lastUrl(onUrlUpdate).toString()).toBe(''));
	});

	it('WHEN neither the search nor the filters find a product THEN one action clears both', async () => {
		const searches = serveProducts((_, url) =>
			url.search === '?limit=100'
				? { items: [MUG, SHOE], total: 2 }
				: { items: [], total: 0 },
		);
		const { user, onUrlUpdate } = renderPage('?q=teapot&category=kitchen');

		expect(
			await screen.findByText('No product matches “teapot” with these filters'),
		).toBeInTheDocument();
		await user.click(
			screen.getByRole('button', { name: 'Clear search and filters' }),
		);

		expect(rowsOf(await table())).toHaveLength(2);
		expect(searchBox()).toHaveValue('');
		expect(searchBox()).toHaveFocus();
		expect(shown('Category')).toBe('Any');
		expect(searches.at(-1)).toBe('?limit=100');
		await waitFor(() => expect(lastUrl(onUrlUpdate).toString()).toBe(''));
	});

	it('WHEN the bar’s Clear filters is pressed THEN the filters and prices empty, an invalid price included, and the search stays', async () => {
		const searches = serveProducts();
		const { user, onUrlUpdate } = renderPage('?q=mug&enrichment=READY');
		await table();
		await user.type(priceBox('Max price'), 'abc');
		expect(await screen.findByRole('alert')).toBeInTheDocument();

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		expect(shown('AI enrichment')).toBe('Any');
		expect(priceBox('Max price')).toHaveValue('');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(searchBox()).toHaveValue('mug');
		expect(
			screen.queryByRole('button', { name: 'Clear filters' }),
		).not.toBeInTheDocument();
		await waitFor(() => expect(searches.at(-1)).toBe('?limit=100&q=mug'));
		await waitFor(() => expect(lastUrl(onUrlUpdate).toString()).toBe('q=mug'));
	});

	it('WHEN no filter is set THEN the bar offers no Clear filters', async () => {
		serveProducts();

		renderPage();

		await table();
		expect(
			screen.queryByRole('button', { name: 'Clear filters' }),
		).not.toBeInTheDocument();
		expect(screen.getByRole('group', { name: 'Filters' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Filters' })).toHaveAttribute(
			'aria-expanded',
			'false',
		);
	});

	it('WHEN filters are set THEN the Filters button says how many, folds and unfolds them on a narrow screen, and a price error stays in view while folded', async () => {
		serveProducts();
		const { user } = renderPage('?enrichment=READY&priceMin=1000');
		await table();

		const toggle = screen.getByRole('button', { name: 'Filters 2 set' });
		const controls = document.getElementById(
			toggle.getAttribute('aria-controls') ?? '',
		);
		const group = screen.getByRole('group', { name: 'Filters' });
		expect(controls).toContainElement(select('AI enrichment'));
		expect(controls).toContainElement(priceBox('Max price'));
		expect(toggle).toHaveAttribute('aria-expanded', 'false');
		expect(controls).toHaveClass('max-lg:hidden');
		expect(group).toHaveClass('max-lg:hidden');

		await user.click(toggle);

		expect(toggle).toHaveAttribute('aria-expanded', 'true');
		expect(controls).not.toHaveClass('max-lg:hidden');
		expect(group).not.toHaveClass('max-lg:hidden');

		await user.clear(priceBox('Min price'));
		await user.type(priceBox('Min price'), '1.234');
		await user.keyboard('{Enter}');
		await user.click(toggle);

		expect(controls).toHaveClass('max-lg:hidden');
		expect(group).not.toHaveClass('max-lg:hidden');
		expect(within(group).getByRole('alert')).toHaveTextContent(
			'“Min price” needs an amount with at most two decimals, like 49.99.',
		);
	});
});

describe('ProductsPage expired image links', () => {
	const START = new Date('2026-12-08T10:00:00.000Z').getTime();
	const MINUTE = 60_000;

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
		searches: string[] = [],
	): number[] {
		const ids = Array.from({ length: count }, () => fakeUuid());
		const requestedAt: number[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, async ({ request }) => {
				searches.push(new URL(request.url).search);
				requestedAt.push(Date.now() - START);
				const answer = requestedAt.length;
				await hold(answer);
				return ok(
					pageWithTotal(
						ids.map((id) =>
							product({ id, image: signedImage(id, `sig-${answer}`) }),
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

	it('WHEN thumbnails fail during a search THEN the refetch asks for the search again, with its q (PROD-09)', async () => {
		const searches: string[] = [];
		serveSignedProducts(3, undefined, searches);
		renderWithProviders(<ProductsPage />, { searchParams: '?q=mug' });
		await waitUntil(() => expect(thumbnails()).toHaveLength(3));

		failToLoad(thumbnails());

		await waitUntil(() => expect(thumbnails()[0].src).toContain('sig-2'));
		expect(searches).toStrictEqual(['?limit=100&q=mug', '?limit=100&q=mug']);
	});

	it('WHEN a search brings a product the full list signed 55 minutes ago THEN its dialog dates the large image link by the search’s answer, shows it and asks no refetch', async () => {
		const requestedAt = serveSignedProducts(1);
		renderWithProviders(<ProductsPage />);
		await waitUntil(() => expect(thumbnails()).toHaveLength(1));

		vi.setSystemTime(START + 55 * MINUTE + 1_000);
		fireEvent.change(searchBox(), { target: { value: 'trail' } });
		await advance(PRODUCTS_SEARCH_DELAY_MS);
		await waitUntil(() => expect(thumbnails()[0].src).toContain('sig-2'));
		fireEvent.click(screen.getByRole('button', { name: 'Trail Runner 2' }));

		await waitUntil(() =>
			expect(
				screen.getByRole('dialog', { name: 'Trail Runner 2' }),
			).toBeInTheDocument(),
		);
		const dialog = screen.getByRole('dialog', { name: 'Trail Runner 2' });
		expect(
			within(dialog).getByRole('link', {
				name: 'Open the large image (opens in a new tab)',
			}),
		).toHaveAttribute('href', expect.stringContaining('sig-2'));
		await advance(1_000);
		expect(requestedAt).toHaveLength(2);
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
