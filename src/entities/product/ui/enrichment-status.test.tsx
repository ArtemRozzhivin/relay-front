import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { readyEnrichment } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import type { ProductEnrichment } from '../model/product';
import { EnrichmentStatus } from './enrichment-status';

const shownTags = () =>
	within(screen.getByRole('list', { name: 'Tags' }))
		.getAllByRole('listitem')
		.map((item) => item.textContent);

describe('EnrichmentStatus', () => {
	it('WHEN the enrichment is PENDING THEN "Not enriched yet", with no category and no tags', () => {
		renderWithProviders(
			<EnrichmentStatus enrichment={{ status: 'PENDING' }} />,
		);

		expect(screen.getByText('Not enriched yet')).toHaveAttribute(
			'data-tone',
			'waiting',
		);
		expect(screen.queryByRole('list')).not.toBeInTheDocument();
	});

	it('WHEN the enrichment is READY THEN the category’s label as a badge and the tags as chips, in the API’s order', () => {
		renderWithProviders(
			<EnrichmentStatus
				enrichment={readyEnrichment({
					category: 'kitchen',
					tags: ['stoneware', 'mug', 'handmade'],
				})}
			/>,
		);

		expect(screen.getByText('Kitchen')).toHaveAttribute('data-slot', 'badge');
		expect(shownTags()).toStrictEqual(['stoneware', 'mug', 'handmade']);
	});

	it('WHEN the tags are asked for as a line THEN they stay a list named Tags, in one line of text joined by commas', () => {
		renderWithProviders(
			<EnrichmentStatus
				enrichment={readyEnrichment({
					category: 'kitchen',
					tags: ['stoneware', 'mug', 'handmade'],
				})}
				tagsAs="line"
			/>,
		);

		expect(screen.getByText('Kitchen')).toHaveAttribute('data-slot', 'badge');
		const list = screen.getByRole('list', { name: 'Tags' });
		expect(list).toHaveTextContent('stoneware, mug, handmade');
		expect(list).toHaveClass('truncate');
		expect(shownTags()).toStrictEqual(['stoneware, ', 'mug, ', 'handmade']);
		expect(list.querySelector('[data-slot="badge"]')).toBeNull();
	});

	it('WHEN a READY enrichment has no tags THEN the category alone', () => {
		renderWithProviders(
			<EnrichmentStatus
				enrichment={readyEnrichment({ category: 'other', tags: [] })}
			/>,
		);

		expect(screen.getByText('Other')).toBeInTheDocument();
		expect(screen.queryByRole('list')).not.toBeInTheDocument();
	});

	it('WHEN the enrichment FAILED THEN "Couldn\'t enrich" carries the API’s error for screen readers, shows it as a tooltip on hover, and takes no focus', async () => {
		const user = userEvent.setup();
		const { container } = renderWithProviders(
			<EnrichmentStatus
				enrichment={{
					status: 'FAILED',
					error: 'category: "gadgets" is not one of the categories',
				}}
			/>,
		);

		const badge = screen.getByText("Couldn't enrich");
		expect(badge).toHaveAttribute('data-tone', 'failed');
		expect(badge).toHaveTextContent(
			'Couldn\'t enrich: category: "gadgets" is not one of the categories',
		);
		expect(container.querySelector('button, a, [tabindex]')).toBeNull();

		await user.hover(badge);

		expect(
			await screen.findByRole('tooltip', {
				name: 'category: "gadgets" is not one of the categories',
			}),
		).toBeInTheDocument();
	});

	it('WHEN the enrichment FAILED and the reason is asked for as text THEN the error shows beside the badge', () => {
		renderWithProviders(
			<EnrichmentStatus
				enrichment={{
					status: 'FAILED',
					error: 'The reply left this product out',
				}}
				reasonAs="text"
			/>,
		);

		expect(screen.getByText("Couldn't enrich")).toBeInTheDocument();
		expect(screen.getByText('The reply left this product out')).toBeVisible();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('WHEN the enrichment FAILED without an error THEN only the badge', () => {
		renderWithProviders(
			<EnrichmentStatus enrichment={{ status: 'FAILED', error: null }} />,
		);

		expect(screen.getByText("Couldn't enrich")).toHaveAttribute(
			'data-tone',
			'failed',
		);
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('WHEN the API sends an enrichment status this build doesn’t know THEN it is shown as it is', () => {
		renderWithProviders(
			<EnrichmentStatus
				enrichment={{ status: 'STALE' } as unknown as ProductEnrichment}
			/>,
		);

		expect(screen.getByText('STALE')).toHaveAttribute('data-tone', 'neutral');
	});
});
