import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { PriceLabel, type Product } from '@/entities/product';

import { api } from '@/shared/api';
import { apiUrl, ok, pageWithTotal, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { product, readyEnrichment } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { ProductsPage } from './products';
import { ProductsTable } from './products-table';

vi.mock('@/entities/product', async (importOriginal) => {
	const original = await importOriginal<typeof import('@/entities/product')>();
	return { ...original, PriceLabel: vi.fn(original.PriceLabel) };
});

const pricesRendered = (): number[] =>
	vi.mocked(PriceLabel).mock.calls.map(([{ priceCents }]) => priceCents);

// A next cursor keeps Load more on screen, whose busy state shows a refetch settling.
const NEXT_CURSOR = 'cursor-2';
const CATALOGUE_SIZE = 4;

const PRODUCTS: Product[] = [
	product({ sku: 'MUG-01', name: 'Stoneware cup', priceCents: 1200 }),
	product({ sku: 'MUG-02', name: 'Glass cup', priceCents: 1300 }),
	product({ sku: 'LAMP-3', name: 'Desk light', priceCents: 4500 }),
];

async function renderLoadedPage() {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () =>
			ok(pageWithTotal(PRODUCTS, NEXT_CURSOR, CATALOGUE_SIZE)),
		),
	);
	const user = userEvent.setup();
	const rendered = renderWithProviders(<ProductsPage />);
	await screen.findByRole('table', { name: 'Products' });
	vi.mocked(PriceLabel).mockClear();
	return { ...rendered, user };
}

const rows = () =>
	within(screen.getByRole('table', { name: 'Products' }))
		.getAllByRole('row')
		.slice(1);

describe('ProductRow', () => {
	it('WHEN a search is typed THEN the rows on screen do not render again before it is asked', async () => {
		const { user } = await renderLoadedPage();

		await user.type(screen.getByRole('searchbox'), 'mug');

		expect(rows()).toHaveLength(3);
		expect(pricesRendered()).toStrictEqual([]);
	});

	it('WHEN a dialog opens and closes THEN only the dialog renders the product', async () => {
		const { user } = await renderLoadedPage();

		await user.click(screen.getByRole('button', { name: 'Glass cup' }));
		await screen.findByRole('dialog', { name: 'Glass cup' });
		await user.keyboard('{Escape}');

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
		expect(new Set(pricesRendered())).toStrictEqual(new Set([1300]));
	});

	it('WHEN the list is asked again and comes back unchanged THEN no row renders again', async () => {
		const asked = vi.fn();
		const { store } = await renderLoadedPage();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () => {
				asked();
				return ok(pageWithTotal(PRODUCTS, NEXT_CURSOR, CATALOGUE_SIZE));
			}),
		);

		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]),
			);
		});

		await waitFor(() => expect(asked).toHaveBeenCalledOnce());
		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'Load more' }),
			).not.toHaveAttribute('aria-busy', 'true'),
		);
		expect(pricesRendered()).toStrictEqual([]);
	});
});

describe('ProductRow enrichment', () => {
	const MARKER = 'AI description';

	function renderRows(items: Product[]) {
		renderWithProviders(
			<ProductsTable
				products={items}
				selectedSkus={new Set()}
				allState={false}
				processing={false}
				onSelect={vi.fn()}
				onSelectAll={vi.fn()}
				onOpen={vi.fn()}
				onExpired={vi.fn()}
			/>,
		);
	}

	it('WHEN a product has no description but the AI wrote one THEN its row carries the AI description marker, outside the name', () => {
		renderRows([
			product({
				name: 'Linen shirt',
				description: null,
				enrichment: readyEnrichment({
					category: 'apparel',
					generatedDescription: 'A loose shirt in washed linen.',
				}),
			}),
		]);

		expect(
			within(screen.getByRole('row', { name: /Linen shirt/ })).getByText(
				MARKER,
			),
		).toBeInTheDocument();
		expect(
			screen.getByRole('button', { name: 'Linen shirt' }),
		).not.toHaveTextContent(MARKER);
		expect(screen.queryByText('A loose shirt in washed linen.')).toBeNull();
	});

	it('WHEN an enriched product shows THEN its cell names it in ink over a quiet SKU, the price sits right, and the category leads its tags on one line', () => {
		renderRows([
			product({
				sku: 'SHIRT-01',
				name: 'Linen shirt',
				priceCents: 4900,
				currency: 'EUR',
				enrichment: readyEnrichment({
					category: 'apparel',
					tags: ['linen', 'summer', 'loose fit'],
				}),
			}),
		]);

		const row = screen.getByRole('row', { name: /Linen shirt/ });
		const [, productCell, priceCell, enrichmentCell, imageCell] =
			within(row).getAllByRole('cell');
		expect(
			within(productCell).getByRole('button', { name: 'Linen shirt' }),
		).toHaveClass('font-medium', 'text-foreground');
		expect(within(productCell).getByText('SHIRT-01')).toHaveClass(
			'font-mono',
			'text-muted-foreground',
		);
		expect(priceCell).toHaveClass('text-right');
		expect(priceCell).toHaveTextContent('€49.00');
		expect(within(enrichmentCell).getByText('Apparel')).toHaveAttribute(
			'data-slot',
			'badge',
		);
		expect(
			within(enrichmentCell).getByRole('list', { name: 'Tags' }),
		).toHaveTextContent('linen, summer, loose fit');
		expect(imageCell).toHaveTextContent('Ready');
	});

	it('WHEN a product has its own description, or neither (a Mug), or is not enriched THEN no marker', () => {
		renderRows([
			product({
				name: 'Desk lamp',
				description: 'A brass lamp.',
				enrichment: readyEnrichment({
					category: 'home',
					generatedDescription: 'A lamp for a desk.',
				}),
			}),
			product({
				name: 'Mug',
				description: null,
				enrichment: readyEnrichment({
					category: 'kitchen',
					generatedDescription: null,
				}),
			}),
			product({
				name: 'Glass cup',
				description: null,
				enrichment: { status: 'PENDING' },
			}),
		]);

		expect(screen.queryByText(MARKER)).not.toBeInTheDocument();
	});
});
