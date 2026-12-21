import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Billing } from '@/entities/billing';
import type { Job } from '@/entities/job';
import type { Product } from '@/entities/product';

import { apiUrl, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deferred, settle } from '@/__tests__/async';
import {
	billing,
	fakeUuid,
	job,
	PRO_LIMITS,
	product,
	productEnrichment,
} from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { keepLost, serveRecordedJobs } from '@/__tests__/product-batches';
import { renderWithProviders } from '@/__tests__/test-utils';

import type { ImportRun } from '../model';
import {
	getProductBatches,
	noteProductJobEvent,
	recordSentJob,
} from '../model/product-batches';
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

function serveBilling(answer: Billing | (() => Promise<Billing>)): {
	reads: () => number;
} {
	let reads = 0;
	server.use(
		http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, async () => {
			reads += 1;
			return ok(typeof answer === 'function' ? await answer() : answer);
		}),
	);
	return { reads: () => reads };
}

function serveEnrichJobs(jobs: Job[]): void {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page(jobs))),
	);
}

function dialogFor(
	selected: Product[],
	{
		open = true,
		importStatus = 'none',
		onConfirm = vi.fn(),
	}: {
		open?: boolean;
		importStatus?: ImportRun['status'];
		onConfirm?: () => void;
	} = {},
) {
	return (
		<EnrichConfirm
			open={open}
			selected={selected}
			importStatus={importStatus}
			onClose={vi.fn()}
			onConfirm={onConfirm}
		/>
	);
}

function renderDialog(selected: Product[], onConfirm = vi.fn()) {
	return renderWithProviders(dialogFor(selected, { onConfirm }));
}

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

		renderDialog(todo(400));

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
		const key = keepLost(
			'ai.enrich',
			todo(20).map((item) => item.sku),
		);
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
		keepLost(
			'ai.enrich',
			done.map((item) => item.sku),
		);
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
		serveRecordedJobs();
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

	it('WHEN the check is done THEN the plan is read out in the dialog’s status region, which says nothing while it runs', async () => {
		const answer = deferred();
		serveBilling(async () => {
			await answer.promise;
			return usedOfFree(0);
		});
		const announcements = watchLiveRegions();
		renderDialog(todo(2));

		const dialog = await screen.findByRole('dialog');
		const status = within(dialog).getByRole('status');
		expect(status).toHaveTextContent('');

		answer.resolve();

		await waitFor(() =>
			announcements.expectReadOut(
				status,
				'Enrich 2 products with AI? They go to the AI in 1 job and use 2 of the 100 AI products left on your Free plan this month.',
			),
		);
	});

	it('WHEN the dialog opens again THEN the figure from the last opening can’t be sent on, until billing is read again', async () => {
		serveBilling(usedOfFree(0));
		const { rerender } = renderDialog(todo(2));
		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'Enrich 2 products' }),
			).toHaveAttribute('aria-disabled', 'false'),
		);
		rerender(dialogFor(todo(2), { open: false }));
		const answer = deferred();
		serveBilling(async () => {
			await answer.promise;
			return usedOfFree(0);
		});

		rerender(dialogFor(todo(2)));

		const confirm = screen.getByRole('button', {
			name: 'Checking your allowance…',
		});
		expect(confirm).toHaveAttribute('aria-disabled', 'true');
		answer.resolve();
		await waitFor(() =>
			expect(confirm).toHaveAttribute('aria-disabled', 'false'),
		);
	});

	it('WHEN the import is still being looked up THEN the dialog keeps checking, and can send once it’s known none runs', async () => {
		const billingRead = serveBilling(usedOfFree(0));
		const { rerender } = renderWithProviders(
			dialogFor(todo(2), { importStatus: 'loading' }),
		);
		await waitFor(() => expect(billingRead.reads()).toBe(1));
		await settle();

		const confirm = screen.getByRole('button', {
			name: 'Checking your allowance…',
		});
		expect(confirm).toHaveAttribute('aria-disabled', 'true');

		rerender(dialogFor(todo(2), { importStatus: 'none' }));

		expect(confirm).toHaveAccessibleName('Enrich 2 products');
		expect(confirm).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN this tab’s own unfinished jobs fill Relay’s places THEN the dialog says the job limit is reached, not the allowance', async () => {
		for (let at = 0; at < 10; at += 1) {
			recordSentJob('ai.enrich', { id: fakeUuid(), status: 'QUEUED' }, [
				`SENT-${at}`,
			]);
		}
		serveRecordedJobs();
		serveBilling(usedOfFree(0));

		renderDialog(todo(5));

		const dialog = await screen.findByRole('dialog', {
			name: 'Relay is already at its job limit',
		});
		await waitFor(() =>
			expect(dialog).toHaveAccessibleDescription(
				'Relay works on at most 10 enrichment jobs at once, so 5 products stay selected for when these finish.',
			),
		);
		const shown = within(dialog)
			.getAllByText(/at most 10/)
			.filter((text) => text.closest('[role="status"]') === null);
		expect(shown).toHaveLength(1);
		expect(within(dialog).queryByRole('button', { name: /Enrich/ })).toBeNull();
	});

	it('WHEN the Free plan’s allowance falls short THEN the dialog offers Pro’s monthly AI products', async () => {
		serveBilling(usedOfFree(99));

		renderDialog(todo(2));

		expect(
			await screen.findByRole('link', {
				name: 'Upgrade to Pro for 5,000 AI products a month',
			}),
		).toHaveAttribute('href', '/settings/billing');
	});

	it('WHEN the dialog goes away while a lost batch is being settled THEN billing isn’t read for it, and nothing fails', async () => {
		keepLost('ai.enrich', ['SKU-1']);
		const listed = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async () => {
				await listed.promise;
				return ok(page([]));
			}),
		);
		const billingRead = serveBilling(usedOfFree(0));
		const { unmount } = renderDialog(todo(2));
		await screen.findByRole('dialog');

		unmount();
		listed.resolve();
		await settle();

		expect(billingRead.reads()).toBe(1);
	});

	it('WHEN the jobs this tab recorded as filling Relay’s places have ended unseen THEN opening the dialog reads them, and it plans a send', async () => {
		const ended = Array.from({ length: 10 }, () =>
			job({ id: fakeUuid(), type: 'ai.enrich', status: 'SUCCEEDED' }),
		);
		ended.forEach((each, at) =>
			recordSentJob('ai.enrich', { id: each.id, status: 'QUEUED' }, [
				`SENT-${at}`,
			]),
		);
		serveEnrichJobs(ended);
		serveBilling(usedOfFree(0));

		renderDialog(todo(5));

		const dialog = await screen.findByRole('dialog');
		await waitFor(() =>
			expect(
				within(dialog).getByRole('button', { name: 'Enrich 5 products' }),
			).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(dialog).toHaveAccessibleName('Enrich 5 products with AI?');
	});
});
