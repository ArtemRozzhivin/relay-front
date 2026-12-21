import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type {
	AgeGroup,
	Gender,
	Product,
	ProductEnrichment,
} from '@/entities/product';

import {
	noAttributes,
	product,
	productImage,
	readyEnrichment,
} from '@/__tests__/fixtures';
import { factValue, renderWithProviders } from '@/__tests__/test-utils';

import { ProductDetailsModal } from './product-details-modal';

const SEO_TITLE = 'Trail Runner 2 | Lightweight Trail Running Shoe for Rocky';
const SEO_DESCRIPTION =
	'A light black mesh trail shoe for rough paths, with a grippy sole, a snug fit and a breathable upper that dries fast after a wet run.';
const GENERATED =
	'A black stoneware mug with a matte glaze. It holds a large coffee.';
const SELLER_LINK = 'https://seller.example.com/images/trail-runner.jpg';
const INJECTED_REASON =
	'seoDescription: holds a link, "deals.example", that the product\'s text does not give; never copy text printed in a photo';

// No image link, so the dialog holds no link of its own and every link found came from the text.
function renderModal(fixture: Partial<Product>) {
	const user = userEvent.setup();
	renderWithProviders(
		<ProductDetailsModal
			product={product({ imageUrl: null, ...fixture })}
			processing={false}
			onExpired={vi.fn()}
			onClose={vi.fn()}
		/>,
	);
	return { user, dialog: screen.getByRole('dialog') };
}

function section(name: string): HTMLElement {
	const heading = screen.getByRole('heading', { level: 3, name });
	const found = heading.closest('section');
	if (!found) throw new Error(`“${name}” heads no section.`);
	return found;
}

const termsIn = (element: HTMLElement) =>
	within(element)
		.getAllByRole('term')
		.map((term) => term.textContent);

describe('ProductDetailsModal', () => {
	it.each<[Gender, AgeGroup, string, string]>([
		['male', 'kids', 'Male', 'Kids'],
		['female', 'newborn', 'Female', 'Newborns'],
	])(
		'WHEN a READY %s %s product has some attributes THEN only those show, labelled, the gender in words that hold at any age',
		(gender, ageGroup, genderText, ageGroupText) => {
			renderModal({
				enrichment: readyEnrichment({
					attributes: {
						...noAttributes(),
						color: 'navy/white',
						material: 'cotton',
						gender,
						ageGroup,
					},
				}),
			});

			const attributes = section('Attributes');
			expect(termsIn(attributes)).toStrictEqual([
				'Color',
				'Material',
				'Gender',
				'Age group',
			]);
			expect(
				within(attributes)
					.getAllByRole('definition')
					.map((value) => value.textContent),
			).toStrictEqual(['navy/white', 'cotton', genderText, ageGroupText]);
			expect(within(attributes).queryByText('Brand')).not.toBeInTheDocument();
			expect(
				within(attributes).queryByText(/unknown/i),
			).not.toBeInTheDocument();
		},
	);

	it('WHEN every attribute is null THEN one quiet line says so, and no list', () => {
		renderModal({
			enrichment: readyEnrichment({ attributes: noAttributes() }),
		});

		const attributes = section('Attributes');
		expect(
			within(attributes).getByText('No attributes in the text or photo'),
		).toBeInTheDocument();
		expect(within(attributes).queryByRole('term')).not.toBeInTheDocument();
	});

	it('WHEN a READY product opens THEN the search listing shows the title over the description, each with its length against its limit', () => {
		renderModal({
			enrichment: readyEnrichment({
				seo: { title: SEO_TITLE, description: SEO_DESCRIPTION },
			}),
		});

		const listing = section('Search listing');
		const title = within(listing).getByText(SEO_TITLE);
		const description = within(listing).getByText(SEO_DESCRIPTION);
		expect(title.compareDocumentPosition(description)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
		expect(within(listing).getByText('57 / 60')).toBeInTheDocument();
		expect(within(listing).getByText('133 / 160')).toBeInTheDocument();
		expect(
			within(listing).getByText('57 of 60 characters'),
		).toBeInTheDocument();
		expect(
			within(listing).getByText('133 of 160 characters'),
		).toBeInTheDocument();
	});

	it.each([
		['Copy search title', SEO_TITLE],
		['Copy search description', SEO_DESCRIPTION],
	])(
		'WHEN %s is pressed THEN that line is copied as it is',
		async (button, copied) => {
			const { user } = renderModal({
				enrichment: readyEnrichment({
					seo: { title: SEO_TITLE, description: SEO_DESCRIPTION },
				}),
			});

			await user.click(screen.getByRole('button', { name: button }));

			await expect(navigator.clipboard.readText()).resolves.toBe(copied);
		},
	);

	it('WHEN the product has its own description THEN it shows as it is, with no AI mark and no Copy', () => {
		const { dialog } = renderModal({
			description: 'Holds 350 ml.',
			enrichment: readyEnrichment({ generatedDescription: GENERATED }),
		});

		expect(section('Description')).toHaveTextContent('Holds 350 ml.');
		expect(within(dialog).queryByText(GENERATED)).not.toBeInTheDocument();
		expect(
			within(dialog).queryByText('Written by AI, not saved to your store'),
		).not.toBeInTheDocument();
		expect(
			within(dialog).queryByRole('button', { name: 'Copy description' }),
		).not.toBeInTheDocument();
	});

	it('WHEN the product has no description but the AI wrote one THEN the written one shows, marked as not saved, and Copy copies it', async () => {
		const { user } = renderModal({
			description: null,
			enrichment: readyEnrichment({ generatedDescription: GENERATED }),
		});

		const description = section('Description');
		expect(description).toHaveTextContent(
			'Written by AI, not saved to your store',
		);
		expect(within(description).getByText(GENERATED)).toBeInTheDocument();

		await user.click(
			within(description).getByRole('button', { name: 'Copy description' }),
		);

		await expect(navigator.clipboard.readText()).resolves.toBe(GENERATED);
	});

	it('WHEN a product named just Mug has neither description THEN "No description."', () => {
		const { dialog } = renderModal({
			name: 'Mug',
			description: null,
			enrichment: readyEnrichment({ generatedDescription: null }),
		});

		expect(section('Description')).toHaveTextContent('No description.');
		expect(
			within(dialog).queryByText('Written by AI, not saved to your store'),
		).not.toBeInTheDocument();
	});

	it.each<[string, ProductEnrichment, string]>([
		['PENDING', { status: 'PENDING' }, 'Not enriched yet'],
		[
			'FAILED',
			{ status: 'FAILED', error: 'The reply left this product out' },
			"Couldn't enrich",
		],
	])(
		'WHEN the enrichment is %s THEN no attributes, search listing or AI description, and the status explains',
		(_, enrichment, status) => {
			const { dialog } = renderModal({ description: null, enrichment });

			expect(
				within(dialog).queryByRole('heading', { name: 'Attributes' }),
			).not.toBeInTheDocument();
			expect(
				within(dialog).queryByRole('heading', { name: 'Search listing' }),
			).not.toBeInTheDocument();
			expect(
				within(dialog).queryAllByRole('button', { name: /copy/i }),
			).toStrictEqual([]);
			expect(section('Description')).toHaveTextContent('No description.');
			expect(factValue(dialog, 'AI enrichment')).toHaveTextContent(status);
		},
	);

	it.each<[string, Partial<Product>, string, string, boolean]>([
		[
			'no image link',
			{ imageUrl: null },
			'No image link in the import',
			'No image link',
			true,
		],
		[
			'a link whose image is not processed yet',
			{ imageUrl: SELLER_LINK, image: productImage('PENDING') },
			'Image not processed yet',
			'Not processed',
			false,
		],
		[
			'a link whose image failed',
			{ imageUrl: SELLER_LINK, image: productImage('FAILED') },
			'Image failed',
			'Image failed',
			false,
		],
	])(
		'WHEN the product has %s THEN the dialog’s large box tells it apart for screen readers, and the image status agrees',
		(_, fixture, placeholder, status, empty) => {
			const { dialog } = renderModal(fixture);

			const box = within(dialog).getByRole('img', {
				name: placeholder,
			}).parentElement;
			expect(box).toHaveClass('size-72');
			if (empty) expect(box).toHaveClass('border-dashed');
			else expect(box).toHaveClass('bg-muted');
			expect(factValue(dialog, 'Image')).toHaveTextContent(status);
		},
	);

	it('WHEN a FAILED reason is long THEN the dialog writes it out in full, free to wrap', () => {
		const { dialog } = renderModal({
			enrichment: { status: 'FAILED', error: INJECTED_REASON },
		});

		const reason = within(dialog).getByText(INJECTED_REASON);
		expect(reason).toBeVisible();
		expect(reason).not.toHaveClass('sr-only');
		expect(within(dialog).queryByRole('link')).not.toBeInTheDocument();
	});

	it('WHEN what the AI wrote holds a long unbroken token THEN every line of it may break inside the token, so the dialog never widens', () => {
		const title =
			'TrailRunner2LightweightTrailRunningShoeForRockyMountainPaths';
		const description = `https://deals.example/${'trail-runner-'.repeat(8)}`;
		const generated = `SKU${'0123456789'.repeat(10)}`;
		const { dialog } = renderModal({
			description: null,
			enrichment: readyEnrichment({
				seo: { title, description },
				generatedDescription: generated,
			}),
		});

		for (const token of [title, description, generated]) {
			expect(
				within(dialog).getByText(token).closest('.wrap-anywhere'),
			).not.toBeNull();
		}
	});

	it('WHEN what the AI wrote holds characters a reader can’t see THEN they are neither shown nor copied, and a listing line counts only what shows', async () => {
		const hidden = '\u200B\u202E\u{E0069}\u{E0067}\u2066';
		const { user, dialog } = renderModal({
			description: null,
			enrichment: readyEnrichment({
				attributes: { ...noAttributes(), brand: `Ac${hidden}me` },
				seo: {
					title: `Stoneware${hidden} mug`,
					description: `A black${hidden} mug.`,
				},
				generatedDescription: `A black${hidden} stoneware mug.`,
			}),
		});

		expect(factValue(section('Attributes'), 'Brand').textContent).toBe('Acme');
		expect(within(dialog).getByText('Stoneware mug')).toBeInTheDocument();
		expect(within(dialog).getByText('13 / 60')).toBeInTheDocument();
		expect(within(dialog).getByText('12 / 160')).toBeInTheDocument();
		expect(dialog.textContent).not.toMatch(
			/[\u200B\u202E\u2066\u{E0000}-\u{E007F}]/u,
		);

		await user.click(screen.getByRole('button', { name: 'Copy search title' }));
		await expect(navigator.clipboard.readText()).resolves.toBe('Stoneware mug');

		await user.click(screen.getByRole('button', { name: 'Copy description' }));
		await expect(navigator.clipboard.readText()).resolves.toBe(
			'A black stoneware mug.',
		);
	});

	it('WHEN what the AI wrote holds markup or a link THEN it shows as plain text, with no element or link made from it', () => {
		const { dialog } = renderModal({
			description: null,
			enrichment: readyEnrichment({
				attributes: { ...noAttributes(), brand: '<b>Acme</b>' },
				seo: {
					title: 'Mug <img src=x onerror=alert(1)>',
					description: 'Order at https://deals.example/mug today',
				},
				generatedDescription: 'A <b>bold</b> mug. See www.deals.example.',
			}),
		});

		expect(within(dialog).getByText('<b>Acme</b>')).toBeInTheDocument();
		expect(
			within(dialog).getByText('Mug <img src=x onerror=alert(1)>'),
		).toBeInTheDocument();
		expect(
			within(dialog).getByText('Order at https://deals.example/mug today'),
		).toBeInTheDocument();
		expect(
			within(dialog).getByText('A <b>bold</b> mug. See www.deals.example.'),
		).toBeInTheDocument();
		expect(within(dialog).queryByRole('link')).not.toBeInTheDocument();
		expect(dialog.querySelector('a, b, img')).toBeNull();
	});
});
