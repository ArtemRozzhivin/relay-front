import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Billing } from '@/entities/billing';
import type { Job } from '@/entities/job';
import type { Product } from '@/entities/product';

import { apiUrl, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deferred } from '@/__tests__/async';
import {
	billing,
	fakeUuid,
	job,
	PRO_LIMITS,
	product,
	productEnrichment,
} from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { forgetProductBatches } from '../model';
import {
	getProductBatches,
	noteProductJobEvent,
	recordSentJob,
	startSending,
	stopSending,
} from '../model/product-batches';
import { forgetSettleTimingForTests } from '../model/settle-product-batches';
import { EnrichConfirm } from './enrich-confirm';

const todo = (count: number): Product[] =>
	Array.from({ length: count }, (_, index) =>
		product({
			sku: `SKU-${index + 1}`,
			enrichment: productEnrichment('PENDING'),
		}),
	);

const others = (count: number): Product[] =>
	Array.from({ length: count }, (_, index) =>
		product({
			sku: `OTHER-${index + 1}`,
			enrichment: productEnrichment('PENDING'),
		}),
	);

const usedOfFree = (aiProducts: number): Billing => {
	const free = billing();
	return { ...free, usage: { ...free.usage, aiProducts } };
};

function serveBilling(answer: Billing | (() => Promise<Billing>)): void {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, async () =>
			ok(typeof answer === 'function' ? await answer() : answer),
		),
	);
}

function serveEnrichJobs(jobs: Job[]): void {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page(jobs))),
	);
}

function keepLost(skus: string[]): string {
	const key = fakeUuid();
	startSending('ai.enrich', { skus, key });
	stopSending('ai.enrich', key, { keep: true });
	return key;
}

function renderDialog(selected: Product[], onConfirm = vi.fn()) {
	return renderWithProviders(
		<EnrichConfirm
			open
			selected={selected}
			blockedReason={null}
			onClose={vi.fn()}
			onConfirm={onConfirm}
		/>,
	);
}

beforeEach(() => {
	forgetProductBatches();
	forgetSettleTimingForTests();
});

afterEach(() => {
	vi.useRealTimers();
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

	it('WHEN a batch whose answer was lost turns out to have run THEN the dialog gives the whole allowance left and sets nothing aside', async () => {
		const key = keepLost(todo(20).map((item) => item.sku));
		serveEnrichJobs([
			job({
				type: 'ai.enrich',
				status: 'SUCCEEDED',
				idempotencyKey: key,
				createdAt: new Date().toISOString(),
			}),
		]);
		serveBilling(usedOfFree(20));

		renderDialog(others(80));

		const dialog = await screen.findByRole('dialog', {
			name: 'Enrich 80 products with AI?',
		});
		await waitFor(() =>
			expect(
				within(dialog).getByRole('button', { name: 'Enrich 80 products' }),
			).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(within(dialog).queryByText(/set aside/)).toBeNull();
		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
	});

	it('WHEN every product of a kept batch is ticked again and all are enriched THEN the dialog has nothing to send and lets its key go', async () => {
		const done = todo(3).map((item) => ({
			...item,
			enrichment: productEnrichment('READY'),
		}));
		keepLost(done.map((item) => item.sku));
		serveEnrichJobs([]);
		serveBilling(usedOfFree(20));

		renderDialog(done);

		await screen.findByRole('dialog', { name: 'Nothing to enrich' });
		await waitFor(() =>
			expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]),
		);
	});

	it('WHEN this tab’s AI jobs started more than a few seconds before billing was read THEN only the one still queued is set aside', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
		const sent = [fakeUuid(), fakeUuid(), fakeUuid()];
		sent.forEach((id, at) =>
			recordSentJob(
				'ai.enrich',
				{ id, status: 'QUEUED' },
				Array.from({ length: 20 }, (_, index) => `SENT-${at}-${index}`),
			),
		);
		for (const id of sent.slice(0, 2)) {
			noteProductJobEvent({
				id,
				status: 'RUNNING',
				attempts: 1,
				updatedAt: new Date().toISOString(),
			});
		}
		vi.setSystemTime(Date.now() + 15_000);
		serveBilling(usedOfFree(40));

		renderDialog(others(30));

		const dialog = await screen.findByRole('dialog', {
			name: 'Enrich 30 products with AI?',
		});
		await waitFor(() =>
			expect(
				within(dialog).getByText(
					'20 more are set aside for products already on their way.',
				),
			).toBeInTheDocument(),
		);
		expect(dialog).toHaveAccessibleDescription(
			/use 30 of the 40 AI products left/,
		);
	});

	it('WHEN the allowance is still being read THEN the confirm button says so and can’t be pressed, and the answer doesn’t press it', async () => {
		const answer = deferred();
		serveBilling(async () => {
			await answer.promise;
			return usedOfFree(0);
		});
		const onConfirm = vi.fn();
		const user = userEvent.setup();
		renderDialog(todo(2), onConfirm);

		const pending = await screen.findByRole('button', {
			name: 'Checking your allowance…',
		});
		expect(pending).toHaveAttribute('aria-busy', 'true');
		expect(pending).toHaveAttribute('aria-disabled', 'true');
		await user.click(pending);

		answer.resolve();

		await waitFor(() =>
			expect(pending).toHaveAccessibleName('Enrich 2 products'),
		);
		expect(pending).toHaveAttribute('aria-disabled', 'false');
		expect(onConfirm).not.toHaveBeenCalled();
	});
});
