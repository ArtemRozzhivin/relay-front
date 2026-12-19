import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { product, productImage } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import type { ProductImage } from '../model/product';
import { EnrichmentStatus } from './enrichment-status';
import { ImageStatus } from './image-status';
import { ProductThumbnail } from './product-thumbnail';

const PRODUCTS =
	'https://example-bucket.s3.eu-central-1.amazonaws.com/products/user-1';
const SELLER_LINK = 'https://seller.example.com/images/mug.png';
const ALT = 'Stoneware mug';

// Held links outlive a render, so each test gets pictures of its own.
let pictures = 0;
let object = '';
let otherObject = '';

beforeEach(() => {
	pictures += 1;
	object = `${PRODUCTS}/product-${pictures}/source-a`;
	otherObject = `${PRODUCTS}/product-${pictures}/source-b`;
});

const signed = (picture: string, size: string, signature: string) =>
	`${picture}/${size}.webp?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=3600&X-Amz-Signature=${signature}`;

const ready = (signature: string, picture = object): ProductImage => ({
	status: 'READY',
	thumb: signed(picture, 'thumb', signature),
	medium: signed(picture, 'medium', signature),
	large: signed(picture, 'large', signature),
});

function renderThumbnail(image: ProductImage | null) {
	const onExpired = vi.fn();
	const rendered = renderWithProviders(
		<ProductThumbnail image={image} alt={ALT} onExpired={onExpired} />,
	);
	const show = (next: ProductImage | null) =>
		rendered.rerender(
			<ProductThumbnail image={next} alt={ALT} onExpired={onExpired} />,
		);
	return { ...rendered, onExpired, show };
}

const thumbnail = () => screen.getByRole('img', { name: ALT });

describe('ProductThumbnail', () => {
	it('WHEN the image is READY THEN one <img> shows image.thumb, filling a fixed square box', () => {
		const image = ready('first');

		renderThumbnail(image);

		const img = thumbnail();
		expect(img).toHaveAttribute('src', signed(object, 'thumb', 'first'));
		expect(img).toHaveClass('size-full', 'object-cover');
		expect(img.parentElement).toHaveClass('size-10', 'overflow-hidden');
		expect(screen.getAllByRole('img')).toHaveLength(1);
	});

	it.each([
		['medium', 'size-72'],
		['large', 'size-96'],
	] as const)(
		'WHEN the size is %s THEN the <img> shows that link whole, contained in a larger square box (PROD-04, PROD-13)',
		(size, box) => {
			renderWithProviders(
				<ProductThumbnail image={ready('first')} alt={ALT} size={size} />,
			);

			const img = thumbnail();
			expect(img).toHaveAttribute('src', signed(object, size, 'first'));
			expect(img).toHaveClass('object-contain');
			expect(img.parentElement).toHaveClass(box);
			expect(img.parentElement).not.toHaveClass('size-10');
		},
	);

	it('WHEN a medium link fails and the image is re-signed THEN the new medium link shows and onExpired was called once', () => {
		const onExpired = vi.fn();
		const { rerender } = renderWithProviders(
			<ProductThumbnail
				image={ready('first')}
				alt={ALT}
				size="medium"
				onExpired={onExpired}
			/>,
		);

		fireEvent.error(thumbnail());
		rerender(
			<ProductThumbnail
				image={ready('second')}
				alt={ALT}
				size="medium"
				onExpired={onExpired}
			/>,
		);

		expect(onExpired).toHaveBeenCalledTimes(1);
		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'medium', 'second'),
		);
	});

	it('WHEN the shown link loaded and a refetch re-signs the same image THEN the loaded link stays', () => {
		const { show, onExpired } = renderThumbnail(ready('first'));
		fireEvent.load(thumbnail());

		show(ready('second'));
		show(ready('third'));

		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'first'),
		);
		expect(onExpired).not.toHaveBeenCalled();
	});

	it('WHEN the shown link never loaded and a refetch re-signs the same image THEN the re-signed link shows, since the first may expire before it loads', () => {
		const { show, onExpired } = renderThumbnail(ready('first'));

		show(ready('second'));

		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'second'),
		);
		expect(onExpired).not.toHaveBeenCalled();
	});

	it('WHEN a thumbnail whose link loaded mounts again after a refetch re-signed it THEN the loaded link shows, so the browser’s copy is used', () => {
		const first = renderThumbnail(ready('first'));
		fireEvent.load(thumbnail());
		first.unmount();

		renderThumbnail(ready('second'));

		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'first'),
		);
	});

	it('WHEN the dialog’s medium image loaded and the dialog opens again after a refetch THEN the loaded link shows', () => {
		const first = renderWithProviders(
			<ProductThumbnail image={ready('first')} alt={ALT} size="medium" />,
		);
		fireEvent.load(thumbnail());
		first.unmount();

		renderWithProviders(
			<ProductThumbnail image={ready('second')} alt={ALT} size="medium" />,
		);

		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'medium', 'first'),
		);
	});

	it('WHEN a thumbnail whose link never loaded mounts again THEN the current link shows', () => {
		renderThumbnail(ready('first')).unmount();

		renderThumbnail(ready('second'));

		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'second'),
		);
	});

	it('WHEN a held link fails after a remount THEN the newer link from the list shows without a refetch, and later mounts no longer use the failed one', () => {
		const first = renderThumbnail(ready('first'));
		fireEvent.load(thumbnail());
		first.unmount();

		const second = renderThumbnail(ready('second'));
		fireEvent.error(thumbnail());

		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'second'),
		);
		expect(second.onExpired).not.toHaveBeenCalled();

		fireEvent.error(thumbnail());
		expect(second.onExpired).toHaveBeenCalledTimes(1);
		second.unmount();

		renderThumbnail(ready('third'));
		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'third'),
		);
	});

	it('WHEN the path changes THEN the new link shows at once', () => {
		const { show } = renderThumbnail(ready('first'));

		show(ready('second', otherObject));

		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(otherObject, 'thumb', 'second'),
		);
	});

	it('WHEN the shown link fails to load THEN onExpired is called once and a placeholder replaces the broken image', () => {
		const { onExpired } = renderThumbnail(ready('first'));
		const img = thumbnail();

		fireEvent.error(img);
		fireEvent.error(img);

		expect(onExpired).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('img')).not.toBeInTheDocument();
	});

	it('WHEN two load errors land in one render batch THEN onExpired is still called once', () => {
		const { onExpired } = renderThumbnail(ready('first'));
		const img = thumbnail();

		act(() => {
			img.dispatchEvent(new Event('error'));
			img.dispatchEvent(new Event('error'));
		});

		expect(onExpired).toHaveBeenCalledTimes(1);
	});

	it('WHEN a link failed and the same path comes back with a new signature THEN that link shows, and its own failure calls onExpired again', () => {
		const { show, onExpired } = renderThumbnail(ready('first'));

		fireEvent.error(thumbnail());
		expect(onExpired).toHaveBeenCalledTimes(1);

		show(ready('second'));
		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'second'),
		);

		fireEvent.error(thumbnail());
		expect(onExpired).toHaveBeenCalledTimes(2);

		show(ready('third'));
		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'third'),
		);
		expect(onExpired).toHaveBeenCalledTimes(2);
	});

	it('WHEN a link failed and the very same link comes back THEN it is not retried and onExpired is not called again', () => {
		const { show, onExpired } = renderThumbnail(ready('first'));

		fireEvent.error(thumbnail());
		show(ready('first'));

		expect(screen.queryByRole('img')).not.toBeInTheDocument();
		expect(onExpired).toHaveBeenCalledTimes(1);
	});

	it('WHEN a link failed and the re-signed link then loaded, re-signing again THEN that link stays', () => {
		const { show } = renderThumbnail(ready('first'));

		fireEvent.error(thumbnail());
		show(ready('second'));
		fireEvent.load(thumbnail());
		show(ready('third'));

		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'second'),
		);
	});

	it('WHEN a READY image turns PENDING and back THEN the newest link shows', () => {
		const { show } = renderThumbnail(ready('first'));

		show({ status: 'PENDING' });
		expect(screen.queryByRole('img')).not.toBeInTheDocument();

		show(ready('second'));
		expect(thumbnail()).toHaveAttribute(
			'src',
			signed(object, 'thumb', 'second'),
		);
	});

	it('WHEN no onExpired is given and the link fails THEN the placeholder shows', () => {
		renderWithProviders(<ProductThumbnail image={ready('first')} alt={ALT} />);

		fireEvent.error(thumbnail());

		expect(screen.queryByRole('img')).not.toBeInTheDocument();
	});

	it.each<[string, ProductImage | null]>([
		['no image', null],
		['PENDING', { status: 'PENDING' }],
		['FAILED', { status: 'FAILED', error: 'The server answered 404' }],
	])('WHEN the image is %s THEN a placeholder and no <img>', (_, image) => {
		const { container } = renderThumbnail(image);

		expect(container.querySelector('img')).toBeNull();
		expect(container.querySelector('svg')).not.toBeNull();
	});

	it('WHEN the image FAILED THEN a broken-image placeholder whose tooltip is the API’s error', async () => {
		const user = userEvent.setup();
		const { container } = renderThumbnail({
			status: 'FAILED',
			error: 'Not a readable image: svg is not an accepted image format',
		});

		const trigger = container.querySelector('[data-slot="tooltip-trigger"]');
		expect(trigger).not.toBeNull();
		expect(trigger?.querySelector('.lucide-image-off')).not.toBeNull();
		await user.hover(trigger as Element);

		expect(
			await screen.findByRole('tooltip', {
				name: 'Not a readable image: svg is not an accepted image format',
			}),
		).toBeInTheDocument();
	});

	it('WHEN the image FAILED without an error THEN the broken-image placeholder has no tooltip', () => {
		const { container } = renderThumbnail({ status: 'FAILED', error: null });

		expect(container.querySelector('.lucide-image-off')).not.toBeNull();
		expect(container.querySelector('[data-slot="tooltip-trigger"]')).toBeNull();
	});
});

describe('the seller’s image link', () => {
	it.each<[string, ProductImage | null]>([
		['READY', productImage('READY')],
		['PENDING', productImage('PENDING')],
		['FAILED', productImage('FAILED')],
	])(
		'WHEN a %s product with a seller link renders in every product piece THEN no <img> uses it and the page never mentions it',
		(_, image) => {
			const withLink = product({ imageUrl: SELLER_LINK, image });

			const { container } = renderWithProviders(
				<>
					<ProductThumbnail image={withLink.image} alt={withLink.name} />
					<ImageStatus image={withLink.image} processing />
					<EnrichmentStatus enrichment={withLink.enrichment} />
				</>,
			);

			for (const img of container.querySelectorAll('img')) {
				expect(img.getAttribute('src')).not.toBe(SELLER_LINK);
			}
			expect(document.body.innerHTML).not.toContain(SELLER_LINK);
		},
	);

	it('WHEN a READY product with a seller link renders THEN its only <img> is the processed thumbnail', () => {
		const withLink = product({ imageUrl: SELLER_LINK });

		renderWithProviders(
			<ProductThumbnail image={withLink.image} alt={withLink.name} />,
		);

		const images = screen.getAllByRole('img');
		expect(images).toHaveLength(1);
		expect(images[0]).toHaveAttribute(
			'src',
			withLink.image?.status === 'READY' ? withLink.image.thumb : 'no thumb',
		);
	});
});
