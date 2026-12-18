import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import type { Product } from '@/entities/product';

import { api } from '@/shared/api';
import { apiUrl, ok, pageWithTotal, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { product } from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { renderWithProviders } from '@/__tests__/test-utils';

import { ProductsPage } from './products';

// The bar hides the search and filters while a selection exists, so the rule that a search or
// filter change empties it is checked on useProductSelection itself.
const BAG = product({ sku: 'FW-BACKPACK-01', name: 'Navy backpack' });
const MUG = product({ sku: 'MUG-01', name: 'Stoneware mug' });
const LAMP = product({ sku: 'LAMP-3', name: 'Desk lamp' });
const SHOE = product({ sku: 'SHOE-07', name: 'Trail Runner 2' });

type Answer = { items: Product[]; next?: string; total?: number };

function serveProducts(answer: (url: URL) => Answer): void {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) => {
			const {
				items,
				next = null,
				total = items.length,
			} = answer(new URL(request.url));
			return ok(pageWithTotal(items, next, total));
		}),
	);
}

async function renderPage(answer: (url: URL) => Answer) {
	serveProducts(answer);
	const user = userEvent.setup();
	const rendered = renderWithProviders(<ProductsPage />);
	await screen.findByRole('table', { name: 'Products' });
	return { ...rendered, user };
}

const box = (sku: string) =>
	screen.getByRole('checkbox', { name: `Select ${sku}` });

const selectAllBox = () =>
	screen.getByRole('checkbox', { name: 'Select all products shown' });

const bar = () => screen.queryByRole('region', { name: 'Selected products' });

describe('ProductsPage selection', () => {
	it('WHEN the list shows THEN every row has a box named after its SKU, and none is ticked', async () => {
		await renderPage(() => ({ items: [BAG, MUG] }));

		expect(box('FW-BACKPACK-01')).not.toBeChecked();
		expect(box('MUG-01')).not.toBeChecked();
		expect(selectAllBox()).not.toBeChecked();
		expect(bar()).toBeNull();
	});

	it('WHEN a row’s box is ticked THEN a bar with the count follows the list, it is read out, the search stays usable, and the product’s dialog stays shut', async () => {
		const announcements = watchLiveRegions();
		const { user } = await renderPage(() => ({ items: [BAG, MUG] }));

		await user.click(box('MUG-01'));

		expect(box('MUG-01')).toBeChecked();
		const shown = bar();
		expect(shown).toHaveTextContent('1 selected');
		expect(
			screen
				.getByRole('table', { name: 'Products' })
				.compareDocumentPosition(shown as HTMLElement) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		expect(screen.getByRole('searchbox').closest('[inert]')).toBeNull();
		expect(screen.getByRole('searchbox')).toBeVisible();
		announcements.expectReadOut(
			screen.getByText('1 product selected'),
			'1 product selected',
		);
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('WHEN the click lands in the box’s cell but misses the box THEN nothing is ticked and no dialog opens', async () => {
		const { user } = await renderPage(() => ({ items: [BAG] }));

		const cell = box('FW-BACKPACK-01').closest('td');
		expect(cell).not.toBeNull();
		await user.click(cell as HTMLElement);

		expect(box('FW-BACKPACK-01')).not.toBeChecked();
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('WHEN the header box is ticked THEN every loaded row is; one unticked makes it mixed; ticked again selects all; then unticked clears all', async () => {
		const { user } = await renderPage(() => ({ items: [BAG, MUG, LAMP] }));

		await user.click(selectAllBox());
		expect(bar()).toHaveTextContent('3 selected');
		for (const sku of ['FW-BACKPACK-01', 'MUG-01', 'LAMP-3']) {
			expect(box(sku)).toBeChecked();
		}
		expect(selectAllBox()).toBeChecked();

		await user.click(box('MUG-01'));
		expect(selectAllBox()).toHaveAttribute('aria-checked', 'mixed');
		expect(bar()).toHaveTextContent('2 selected');

		await user.click(selectAllBox());
		expect(selectAllBox()).toBeChecked();
		expect(bar()).toHaveTextContent('3 selected');

		await user.click(selectAllBox());
		expect(selectAllBox()).not.toBeChecked();
		expect(bar()).toBeNull();
	});

	it('WHEN Load more adds rows THEN the selection stays, and the header box turns mixed', async () => {
		const { user } = await renderPage((url) =>
			url.searchParams.has('cursor')
				? { items: [SHOE], total: 3 }
				: { items: [BAG, MUG], next: 'MUG-01', total: 3 },
		);
		await user.click(selectAllBox());

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await screen.findByRole('button', { name: 'Trail Runner 2' });
		expect(box('FW-BACKPACK-01')).toBeChecked();
		expect(box('MUG-01')).toBeChecked();
		expect(box('SHOE-07')).not.toBeChecked();
		expect(selectAllBox()).toHaveAttribute('aria-checked', 'mixed');
		expect(bar()).toHaveTextContent('2 selected');
	});

	it('WHEN a search is typed while products are selected THEN the selection empties', async () => {
		const { user } = await renderPage((url) =>
			url.searchParams.has('q')
				? { items: [MUG], total: 1 }
				: { items: [BAG, MUG] },
		);
		await user.click(box('MUG-01'));
		expect(bar()).toHaveTextContent('1 selected');

		await user.type(screen.getByRole('searchbox'), 'mug');

		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Navy backpack' }),
			).toBeNull(),
		);
		expect(box('MUG-01')).not.toBeChecked();
		expect(bar()).toBeNull();
	});

	it('WHEN a filter changes while products are selected THEN the selection empties', async () => {
		const { user } = await renderPage((url) =>
			url.searchParams.has('enrichment')
				? { items: [MUG], total: 1 }
				: { items: [BAG, MUG] },
		);
		await user.click(box('MUG-01'));

		await user.click(screen.getByRole('combobox', { name: 'AI enrichment' }));
		await user.click(
			await screen.findByRole('option', { name: /not enriched/i }),
		);

		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Navy backpack' }),
			).toBeNull(),
		);
		expect(box('MUG-01')).not.toBeChecked();
		expect(bar()).toBeNull();
	});

	it('WHEN Clear selection is pressed THEN the boxes empty, the bar goes, and focus lands on the header box', async () => {
		const { user } = await renderPage(() => ({ items: [BAG, MUG] }));
		await user.click(selectAllBox());

		await user.click(screen.getByRole('button', { name: 'Clear selection' }));

		expect(bar()).toBeNull();
		expect(box('FW-BACKPACK-01')).not.toBeChecked();
		expect(screen.getByRole('searchbox').closest('[inert]')).toBeNull();
		await waitFor(() => expect(selectAllBox()).toHaveFocus());
	});

	it('WHEN a refetch takes a selected product out of the list THEN it no longer counts', async () => {
		let withMug = true;
		const { user, store } = await renderPage(() => ({
			items: withMug ? [BAG, MUG] : [BAG],
		}));
		await user.click(selectAllBox());
		expect(bar()).toHaveTextContent('2 selected');

		withMug = false;
		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]),
			);
		});

		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Stoneware mug' }),
			).toBeNull(),
		);
		expect(bar()).toHaveTextContent('1 selected');
		expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(
			2,
		);
	});
});
