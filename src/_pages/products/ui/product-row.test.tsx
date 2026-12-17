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

const PRODUCTS: Product[] = [
	product({ sku: 'MUG-01', name: 'Stoneware cup', priceCents: 1200 }),
	product({ sku: 'MUG-02', name: 'Glass cup', priceCents: 1300 }),
	product({ sku: 'LAMP-3', name: 'Desk light', priceCents: 4500 }),
];

async function renderLoadedPage() {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () =>
			ok(pageWithTotal(PRODUCTS, NEXT_CURSOR)),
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
	it('WHEN the filter is typed in THEN the rows still shown do not render again', async () => {
		const { user } = await renderLoadedPage();

		await user.type(screen.getByRole('searchbox'), 'mug');

		await waitFor(() => expect(rows()).toHaveLength(2));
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
				return ok(pageWithTotal(PRODUCTS, NEXT_CURSOR));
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
		const onOpen = vi.fn();
		renderWithProviders(
			<ProductsTable
				products={items}
				processing={false}
				onOpen={onOpen}
				onExpired={vi.fn()}
			/>,
		);
		return { onOpen, user: userEvent.setup() };
	}

	const rowOf = (name: string) =>
		screen.getByRole('button', { name }).closest('tr') as HTMLElement;

	it('WHEN a product has no description but the AI wrote one THEN its row carries the AI description marker, outside the name', () => {
		renderRows([
			product({
				name: 'Linen shirt',
				description: null,
				enrichment: {
					...readyEnrichment('apparel'),
					generatedDescription: 'A loose shirt in washed linen.',
				},
			}),
		]);

		expect(within(rowOf('Linen shirt')).getByText(MARKER)).toBeInTheDocument();
		expect(
			screen.getByRole('button', { name: 'Linen shirt' }),
		).not.toHaveTextContent(MARKER);
		expect(screen.queryByText('A loose shirt in washed linen.')).toBeNull();
	});

	it('WHEN a product has its own description, or neither (a Mug), or is not enriched THEN no marker', () => {
		renderRows([
			product({
				name: 'Desk lamp',
				description: 'A brass lamp.',
				enrichment: {
					...readyEnrichment('home'),
					generatedDescription: 'A lamp for a desk.',
				},
			}),
			product({
				name: 'Mug',
				description: null,
				enrichment: {
					...readyEnrichment('kitchen'),
					generatedDescription: null,
				},
			}),
			product({
				name: 'Glass cup',
				description: null,
				enrichment: { status: 'PENDING' },
			}),
		]);

		expect(screen.queryByText(MARKER)).not.toBeInTheDocument();
	});

	it('WHEN a FAILED reason is long THEN the row shows only the status, the reason goes to screen readers and a hover, and a tap opens the dialog', async () => {
		const reason =
			'seoDescription: holds a link, "deals.example", that the product\'s text does not give; never copy text printed in a photo';
		const item = product({
			name: 'Desk lamp',
			enrichment: { status: 'FAILED', error: reason },
		});
		const { onOpen, user } = renderRows([item]);

		const badge = within(rowOf('Desk lamp')).getByText("Couldn't categorise");
		expect(badge).toHaveTextContent(`Couldn't categorise: ${reason}`);
		expect(within(badge).getByText(`: ${reason}`)).toHaveClass('sr-only');

		await user.hover(badge);
		expect(
			await screen.findByRole('tooltip', { name: reason }),
		).toBeInTheDocument();

		await user.click(badge);
		expect(onOpen).toHaveBeenCalledWith(item.id);
	});
});
