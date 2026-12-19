import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Product } from '@/entities/product';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import {
	billing,
	PRO_LIMITS,
	product,
	productEnrichment,
} from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { forgetProductBatches } from '../model';
import { EnrichConfirm } from './enrich-confirm';

const todo = (count: number): Product[] =>
	Array.from({ length: count }, (_, index) =>
		product({
			sku: `SKU-${index + 1}`,
			enrichment: productEnrichment('PENDING'),
		}),
	);

beforeEach(() => {
	forgetProductBatches();
});

describe('EnrichConfirm', () => {
	it('WHEN both the allowance and the job cap hold products back THEN the dialog doesn’t blame the allowance for what the cap holds', async () => {
		const base = billing({ plan: 'PRO', limits: PRO_LIMITS });
		server.use(
			http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () =>
				ok({
					...base,
					usage: {
						...base.usage,
						aiProducts: PRO_LIMITS.aiProductsPerMonth - 300,
					},
				}),
			),
		);

		renderWithProviders(
			<EnrichConfirm
				open
				selected={todo(400)}
				blockedReason={null}
				onClose={vi.fn()}
				onConfirm={vi.fn()}
			/>,
		);

		const dialog = await screen.findByRole('dialog', {
			name: 'Enrich 200 products with AI?',
		});
		await waitFor(() =>
			expect(dialog).toHaveAccessibleDescription(
				"They go to the AI in 10 jobs and use 200 of the 300 AI products left on your Pro plan this month. The other 100 products are past this month’s AI allowance and stay selected: sent, they would come back as “Couldn't enrich”. It resets on January 1, 2027.",
			),
		);
		expect(
			screen.getByText(
				'Relay works on at most 10 enrichment jobs at once, so 100 products stay selected for when these finish.',
			),
		).toBeInTheDocument();
	});
});
