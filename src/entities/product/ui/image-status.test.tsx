import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import type { ProductImage } from '../model/product';
import { ImageStatus } from './image-status';

const READY: ProductImage = {
	status: 'READY',
	thumb:
		'https://example-bucket.s3.eu-central-1.amazonaws.com/products/u/p/thumb.webp?X-Amz-Signature=t',
	medium:
		'https://example-bucket.s3.eu-central-1.amazonaws.com/products/u/p/medium.webp?X-Amz-Signature=m',
	large:
		'https://example-bucket.s3.eu-central-1.amazonaws.com/products/u/p/large.webp?X-Amz-Signature=l',
};

describe('ImageStatus', () => {
	it.each<[string, ProductImage | null, boolean, string, string]>([
		['no image link', null, true, 'No image link', 'neutral'],
		[
			'PENDING while the products are being processed',
			{ status: 'PENDING' },
			true,
			'Processing',
			'running',
		],
		[
			'PENDING while nothing is being processed',
			{ status: 'PENDING' },
			false,
			'Not processed',
			'waiting',
		],
		['READY', READY, false, 'Ready', 'done'],
	])(
		'WHEN the image is %s THEN the badge reads its label in its tone, with nothing to hover',
		(_, image, processing, label, tone) => {
			renderWithProviders(
				<ImageStatus image={image} processing={processing} />,
			);

			expect(screen.getByText(label)).toHaveAttribute('data-tone', tone);
			expect(screen.queryByRole('button')).not.toBeInTheDocument();
		},
	);

	it('WHEN the image FAILED THEN "Image failed" carries the API’s error for screen readers, shows it as a tooltip on hover, and takes no focus', async () => {
		const user = userEvent.setup();
		const { container } = renderWithProviders(
			<ImageStatus
				image={{
					status: 'FAILED',
					error: 'Gave up after 5 attempts: Timed out',
				}}
				processing={false}
			/>,
		);

		const badge = screen.getByText('Image failed');
		expect(badge).toHaveAttribute('data-tone', 'failed');
		expect(badge).toHaveTextContent(
			'Image failed: Gave up after 5 attempts: Timed out',
		);
		expect(container.querySelector('button, a, [tabindex]')).toBeNull();

		await user.hover(badge);

		expect(
			await screen.findByRole('tooltip', {
				name: 'Gave up after 5 attempts: Timed out',
			}),
		).toBeInTheDocument();
	});

	it('WHEN the image FAILED and the reason is asked for as text THEN the error shows beside the badge', () => {
		renderWithProviders(
			<ImageStatus
				image={{ status: 'FAILED', error: 'The server answered 404' }}
				processing={false}
				reasonAs="text"
			/>,
		);

		expect(screen.getByText('Image failed')).toHaveAttribute(
			'data-tone',
			'failed',
		);
		expect(screen.getByText('The server answered 404')).toBeVisible();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('WHEN the image FAILED without an error THEN only the badge, with nothing to hover', () => {
		renderWithProviders(
			<ImageStatus image={{ status: 'FAILED', error: null }} processing />,
		);

		expect(screen.getByText('Image failed')).toHaveAttribute(
			'data-tone',
			'failed',
		);
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('WHEN the API sends an image status this build doesn’t know THEN it is shown as it is', () => {
		renderWithProviders(
			<ImageStatus
				image={{ status: 'QUARANTINED' } as unknown as ProductImage}
				processing={false}
			/>,
		);

		expect(screen.getByText('QUARANTINED')).toHaveAttribute(
			'data-tone',
			'neutral',
		);
	});
});
