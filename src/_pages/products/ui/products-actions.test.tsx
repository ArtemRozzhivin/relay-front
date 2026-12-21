import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { type AppStore, makeStore } from '@/app/store';

import { recordSentJob } from '@/features/process-products/model/product-batches';

import type { Pipeline } from '@/entities/pipeline';
import type { Product } from '@/entities/product';

import { api } from '@/shared/api';
import {
	apiUrl,
	fail,
	ok,
	page,
	pageWithTotal,
	server,
} from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { deferred, settle } from '@/__tests__/async';
import {
	billing,
	fakeUuid,
	job,
	pipeline,
	product,
} from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import {
	acceptJob,
	keepLost,
	serveJobs,
	skus,
	todo,
} from '@/__tests__/product-batches';
import { renderWithProviders } from '@/__tests__/test-utils';

import { ProductsPage } from './products';

function serveBilling(aiProductsUsed: number): void {
	const base = billing();
	server.use(
		http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () =>
			ok({ ...base, usage: { ...base.usage, aiProducts: aiProductsUsed } }),
		),
	);
}

async function renderPage(items: Product[], store?: AppStore) {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () =>
			ok(pageWithTotal(items)),
		),
	);
	const user = userEvent.setup();
	const rendered = renderWithProviders(<ProductsPage />, { store });
	await screen.findByRole('table', { name: 'Products' });
	return { ...rendered, user };
}

const box = (sku: string) =>
	screen.getByRole('checkbox', { name: `Select ${sku}` });

const selectAllBox = () =>
	screen.getByRole('checkbox', { name: 'Select all products shown' });

const bar = () => screen.queryByRole('region', { name: 'Selected products' });

const shownOutcome = () =>
	document.querySelector<HTMLElement>('[data-slot="notice"]');

async function expectOutcome(text: string | RegExp): Promise<void> {
	await waitFor(() => expect(shownOutcome()).toHaveTextContent(text));
}

const outcomeStatus = () =>
	screen
		.getAllByRole('status')
		.find(
			(status) =>
				status.getAttribute('aria-live') === 'polite' &&
				/started|sent/.test(status.textContent ?? ''),
		);

describe('ProductsPage, Enrich with AI', () => {
	it('WHEN two rows are picked and the dialog confirmed THEN their SKUs go in one ai.enrich job, the outcome is read out in the bar with a link to those jobs, and the selection clears', async () => {
		const announcements = watchLiveRegions();
		const sent = serveJobs();
		const { user } = await renderPage(skus(3).map(todo));

		await user.click(box('SKU-3'));
		await user.click(box('SKU-1'));
		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));

		const dialog = await screen.findByRole('dialog', {
			name: 'Enrich 2 products with AI?',
		});
		await waitFor(() =>
			expect(dialog).toHaveAccessibleDescription(
				'They go to the AI in 1 job and use 2 of the 100 AI products left on your Free plan this month.',
			),
		);
		expect(sent).toHaveLength(0);

		await user.click(
			within(dialog).getByRole('button', { name: 'Enrich 2 products' }),
		);

		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Clear selection' }),
			).toBeNull(),
		);
		expect(box('SKU-1')).not.toBeChecked();
		expect(box('SKU-3')).not.toBeChecked();
		expect(sent).toMatchObject([
			{ type: 'ai.enrich', skus: ['SKU-1', 'SKU-3'] },
		]);
		const message = 'Enrichment started for 2 products in 1 job.';
		await expectOutcome(message);
		const status = outcomeStatus();
		expect(status).toBeDefined();
		announcements.expectReadOut(status as HTMLElement, message);
		expect(
			within(bar() as HTMLElement).getByRole('link', {
				name: 'See them in Jobs',
			}),
		).toHaveAttribute('href', `${ROUTING_PATH.JOBS}?type=ai.enrich`);
		await waitFor(() => expect(selectAllBox()).toHaveFocus());

		await user.click(screen.getByRole('button', { name: 'Dismiss' }));

		expect(bar()).toBeNull();
	});

	it('WHEN fewer AI products are left than picked THEN the dialog says plainly what goes and what stays, only those that fit are sent, and the rest stay selected', async () => {
		serveBilling(97);
		const sent = serveJobs();
		const { user } = await renderPage(skus(5).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));

		const dialog = await screen.findByRole('dialog', {
			name: 'Enrich 3 products with AI?',
		});
		await waitFor(() =>
			expect(dialog).toHaveAccessibleDescription(
				/^Only 3 AI products are left on your Free plan this month, so 3 are sent and the other 2 stay selected: sent past the allowance, they would come back as “Couldn't enrich”\. It resets on /,
			),
		);
		expect(
			within(dialog).getByRole('link', {
				name: 'Upgrade to Pro for 5,000 AI products a month',
			}),
		).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);

		await user.click(
			within(dialog).getByRole('button', { name: 'Enrich 3 products' }),
		);

		await expectOutcome(/^Enrichment started for 3 products in 1 job\./);
		expect(sent).toMatchObject([
			{ type: 'ai.enrich', skus: ['SKU-1', 'SKU-2', 'SKU-3'] },
		]);
		expect(shownOutcome()).toHaveTextContent(
			/2 products stay selected: this month’s AI allowance doesn’t cover them\./,
		);
		expect(bar()).toHaveTextContent('2 selected');
		expect(box('SKU-1')).not.toBeChecked();
		expect(box('SKU-4')).toBeChecked();
		expect(box('SKU-5')).toBeChecked();
	});

	it('WHEN the month’s AI products are used THEN the dialog says so and offers nothing to send', async () => {
		serveBilling(100);
		const sent = serveJobs();
		const { user } = await renderPage(skus(2).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));

		const dialog = await screen.findByRole('dialog', {
			name: 'No AI products left this month',
		});
		expect(dialog).toHaveAccessibleDescription(
			/^Your Free plan’s 100 AI products for this month are used, so nothing is sent/,
		);
		expect(
			within(dialog).queryByRole('button', { name: /^Enrich/ }),
		).toBeNull();
		await user.click(within(dialog).getByRole('button', { name: 'OK' }));
		expect(sent).toHaveLength(0);
	});

	it('WHEN billing can’t be loaded THEN the dialog shows why with Retry, sends nothing, and sends once billing has loaded', async () => {
		let billingFails = true;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () =>
				billingFails
					? fail(500, 'INTERNAL_ERROR', 'Internal server error')
					: ok(billing()),
			),
		);
		const sent = serveJobs();
		const { user } = await renderPage(skus(1).map(todo));

		await user.click(box('SKU-1'));
		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));

		const dialog = await screen.findByRole('dialog');
		await waitFor(() =>
			expect(dialog).toHaveAccessibleDescription(
				'How many AI products are left this month couldn’t be checked, so nothing is sent until it is.',
			),
		);
		const confirm = within(dialog).getByRole('button', {
			name: 'Enrich 1 product',
		});
		expect(confirm).toHaveAttribute('aria-disabled', 'true');
		await user.click(confirm);
		expect(sent).toHaveLength(0);

		billingFails = false;
		await user.click(within(dialog).getByRole('button', { name: 'Retry' }));

		await waitFor(() =>
			expect(dialog).toHaveAccessibleDescription(
				'They go to the AI in 1 job and use 1 of the 88 AI products left on your Free plan this month.',
			),
		);
		await user.click(confirm);

		await expectOutcome(/^Enrichment started for 1 product in 1 job\./);
		expect(sent).toHaveLength(1);
	});

	it('WHEN products were held back for the allowance and billing hasn’t moved yet THEN a second press finds none left and sends nothing', async () => {
		serveBilling(97);
		const sent = serveJobs();
		const { user } = await renderPage(skus(5).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));
		const dialog = await screen.findByRole('dialog', {
			name: 'Enrich 3 products with AI?',
		});
		await user.click(
			within(dialog).getByRole('button', { name: 'Enrich 3 products' }),
		);
		await expectOutcome(/^Enrichment started for 3 products in 1 job\./);

		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));

		const again = await screen.findByRole('dialog', {
			name: 'No AI products free right now',
		});
		await waitFor(() =>
			expect(again).toHaveAccessibleDescription(
				'The rest of this month’s AI products are set aside for products already on their way, so nothing is sent: send these when those jobs finish.',
			),
		);
		expect(
			within(again).queryByRole('button', { name: /^Enrich \d/ }),
		).toBeNull();
		expect(sent).toHaveLength(1);
	});
});

function serveImport(answer: () => Response | Promise<Response>) {
	server.use(http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, answer));
}

function serveImportOf(current: Pipeline): () => number {
	let reads = 0;
	serveImport(() =>
		ok(
			page([
				job({
					type: 'import.csv',
					status: 'SUCCEEDED',
					pipelineId: current.id,
				}),
			]),
		),
	);
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(current.id)}`, () => {
			reads += 1;
			return ok(current);
		}),
	);
	return () => reads;
}

describe('ProductsPage, the latest import', () => {
	it('WHEN it is still running THEN both actions are unavailable, say why with a link to it, and send nothing', async () => {
		const running = pipeline({ status: 'RUNNING' });
		serveImportOf(running);
		const sent = serveJobs();
		const { user } = await renderPage(skus(2).map(todo));

		await user.click(selectAllBox());

		const reason =
			'An import is still enriching and processing products. Wait until it finishes. See the import';
		const enrich = screen.getByRole('button', { name: 'Enrich with AI' });
		const images = screen.getByRole('button', { name: 'Process images' });
		await waitFor(() =>
			expect(enrich).toHaveAttribute('aria-disabled', 'true'),
		);
		expect(images).toHaveAttribute('aria-disabled', 'true');
		expect(enrich).toHaveAccessibleDescription(reason);
		expect(images).toHaveAccessibleDescription(reason);
		expect(
			screen.getByRole('link', { name: 'See the import' }),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(running.id));

		await user.click(enrich);
		await user.click(images);

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(sent).toHaveLength(0);
	});

	it('WHEN the page is opened again, and when the dialog opens THEN the import is read again, so one the socket missed the end of holds nothing', async () => {
		const finished = pipeline({ status: 'COMPLETED' });
		const reads = serveImportOf(finished);
		const store = makeStore();
		const first = await renderPage(skus(1).map(todo), store);
		await waitFor(() => expect(reads()).toBe(1));
		first.unmount();

		const { user } = await renderPage(skus(1).map(todo), store);
		await waitFor(() => expect(reads()).toBe(2));

		await user.click(box('SKU-1'));
		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));

		await waitFor(() => expect(reads()).toBe(3));
	});

	it('WHEN the dialog’s re-read of the import is still out THEN its confirm waits for it, and sends once none is found running', async () => {
		const finished = pipeline({ status: 'COMPLETED' });
		serveImportOf(finished);
		serveBilling(0);
		const { user } = await renderPage(skus(1).map(todo));
		await user.click(box('SKU-1'));
		const enrich = screen.getByRole('button', { name: 'Enrich with AI' });
		await waitFor(() =>
			expect(enrich).toHaveAttribute('aria-disabled', 'false'),
		);
		const reread = deferred();
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(finished.id)}`,
				async () => {
					await reread.promise;
					return ok(finished);
				},
			),
		);

		await user.click(enrich);
		const dialog = await screen.findByRole('dialog', {
			name: 'Enrich 1 product with AI?',
		});
		await settle();

		const confirm = within(dialog).getByRole('button', {
			name: 'Checking your allowance…',
		});
		expect(confirm).toHaveAttribute('aria-disabled', 'true');

		reread.resolve();
		await waitFor(() =>
			expect(confirm).toHaveAttribute('aria-disabled', 'false'),
		);
	});

	it('WHEN it is still being looked up THEN both actions wait, with nothing to explain', async () => {
		const lookup = deferred();
		serveImport(async () => {
			await lookup.promise;
			return ok(page([]));
		});
		const sent = serveJobs();
		const { user } = await renderPage(skus(1).map(todo));

		await user.click(box('SKU-1'));
		const images = screen.getByRole('button', { name: 'Process images' });

		expect(images).toHaveAttribute('aria-disabled', 'true');
		expect(images).not.toHaveAccessibleDescription();
		await user.click(images);
		expect(sent).toHaveLength(0);

		lookup.resolve();
		await waitFor(() =>
			expect(images).toHaveAttribute('aria-disabled', 'false'),
		);
	});

	it('WHEN it can’t be looked up THEN both actions stay available: Relay’s caps and the allowance still hold', async () => {
		serveImport(() => fail(500, 'INTERNAL_ERROR', 'Internal server error'));
		const sent = serveJobs();
		const { user } = await renderPage(skus(1).map(todo));

		await user.click(box('SKU-1'));
		const images = screen.getByRole('button', { name: 'Process images' });
		await waitFor(() =>
			expect(images).toHaveAttribute('aria-disabled', 'false'),
		);
		await user.click(images);

		await expectOutcome(/^Image processing started for 1 product in 1 job\./);
		expect(sent).toHaveLength(1);
	});
});

describe('ProductsPage, products already on their way', () => {
	it('WHEN images are pressed again for products whose job hasn’t ended THEN nothing goes and they are said to be on their way', async () => {
		const sent = serveJobs();
		const { user } = await renderPage(skus(2).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Process images' }));
		await expectOutcome(/^Image processing started for 2 products in 1 job\./);

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Process images' }));

		await expectOutcome('Nothing was sent. 2 were already on their way.');
		expect(sent).toHaveLength(1);
	});

	it('WHEN enrichment is pressed again for products whose job hasn’t ended THEN the dialog skips them as on their way', async () => {
		const sent = serveJobs();
		const { user } = await renderPage(skus(2).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));
		const dialog = await screen.findByRole('dialog', {
			name: 'Enrich 2 products with AI?',
		});
		const confirm = within(dialog).getByRole('button', {
			name: /Enrich 2 products|Checking your allowance…/,
		});
		await waitFor(() =>
			expect(confirm).toHaveAccessibleName('Enrich 2 products'),
		);
		await user.click(confirm);
		await expectOutcome(/^Enrichment started for 2 products in 1 job\./);

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));

		const again = await screen.findByRole('dialog', {
			name: 'Nothing to enrich',
		});
		expect(again).toHaveAccessibleDescription(
			'2 already on their way are skipped.',
		);
		expect(sent).toHaveLength(1);
	});
});

describe('ProductsPage, Process images', () => {
	it('WHEN pressed THEN image.process jobs go at once, without a dialog, and products with no image link are skipped and said so', async () => {
		const sent = serveJobs();
		const { user } = await renderPage([
			...skus(2).map(todo),
			product({ sku: 'NO-LINK', imageUrl: null, image: null }),
		]);

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Process images' }));

		await expectOutcome(
			'Image processing started for 2 products in 1 job. 1 had no image link.',
		);
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(sent).toMatchObject([
			{ type: 'image.process', skus: ['SKU-1', 'SKU-2'] },
		]);
		expect(bar()).not.toHaveTextContent('selected');
		await waitFor(() => expect(selectAllBox()).toHaveFocus());
	});

	it('WHEN Relay refuses the second batch for its cap THEN the outcome says what started and what didn’t, and the unsent stay selected', async () => {
		const sent = serveJobs((entry, index) =>
			index === 1
				? fail(
						429,
						'TOO_MANY_UNFINISHED_JOBS',
						'At most 50 image.process jobs can be unfinished at once; send this one when one of them finishes',
					)
				: acceptJob(entry, index),
		);
		const { user } = await renderPage(skus(60).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Process images' }));

		await expectOutcome(
			'Image processing started for 50 products in 1 job. At most 50 image.process jobs can be unfinished at once; send this one when one of them finishes. 10 products weren’t sent and stay selected: send them when some of those jobs finish.',
		);
		expect(sent).toHaveLength(2);
		expect(bar()).toHaveTextContent('10 selected');
		expect(box('SKU-50')).not.toBeChecked();
		expect(box('SKU-51')).toBeChecked();
		expect(box('SKU-60')).toBeChecked();
	});

	it('WHEN Relay rate-limits the first batch THEN nothing is sent, the wait counts down, and the actions are unavailable until it ends', async () => {
		serveJobs(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '30' },
			}),
		);
		const { user } = await renderPage(skus(2).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Process images' }));

		await expectOutcome(
			'Nothing was sent. Too many requests — try again shortly. 2 products weren’t sent and stay selected: send them once the wait is over.',
		);
		expect(screen.getByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 30 s.',
		);
		expect(
			screen.getByRole('button', { name: 'Process images' }),
		).toHaveAttribute('aria-disabled', 'true');
		expect(
			screen.getByRole('button', { name: 'Enrich with AI' }),
		).toHaveAttribute('aria-disabled', 'true');
		expect(bar()).toHaveTextContent('2 selected');
	});

	it('WHEN a batch gets no answer THEN the outcome says it may have started and that sending again won’t start it twice', async () => {
		serveJobs(() => HttpResponse.error());
		const { user } = await renderPage(skus(2).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Process images' }));

		await expectOutcome(
			/^Nothing was sent\. Can't reach Relay\. Check your connection\. Job 1 may have started: sending it again won’t start it twice\. 2 products weren’t sent and stay selected: send them again\.$/,
		);
		expect(bar()).toHaveTextContent('2 selected');
	});
});

describe('ProductsPage, while the actions wait', () => {
	it('WHEN products are ticked THEN billing isn’t read, until the Enrich dialog opens', async () => {
		let reads = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () => {
				reads += 1;
				return ok(billing());
			}),
		);
		const { user } = await renderPage(skus(2).map(todo));

		await user.click(box('SKU-1'));
		await settle();
		expect(reads).toBe(0);

		await user.click(screen.getByRole('button', { name: 'Enrich with AI' }));

		await screen.findByRole('dialog', { name: 'Enrich 1 product with AI?' });
		await waitFor(() => expect(reads).toBe(1));
	});

	it('WHEN a refetch takes a product out of the list while kept image batches are settled THEN Process images sends only the products still shown', async () => {
		keepLost('image.process', ['OLD-1']);
		const sent = serveJobs();
		const listed = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async ({ request }) => {
				const type = new URL(request.url).searchParams.get('type');
				if (type === 'image.process') await listed.promise;
				return ok(page([]));
			}),
		);
		const store = makeStore();
		const { user } = await renderPage(skus(2).map(todo), store);
		await user.click(selectAllBox());
		const refetched = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, async () => {
				await refetched.promise;
				return ok(pageWithTotal([todo('SKU-1')]));
			}),
		);
		store.dispatch(api.util.invalidateTags(['Product']));

		await user.click(screen.getByRole('button', { name: 'Process images' }));
		refetched.resolve();
		await waitFor(() =>
			expect(
				screen.queryByRole('checkbox', { name: 'Select SKU-2' }),
			).toBeNull(),
		);
		listed.resolve();

		await expectOutcome(/^Image processing started for 1 product in 1 job\./);
		expect(sent).toMatchObject([{ type: 'image.process', skus: ['SKU-1'] }]);
	});

	it('WHEN the image jobs this tab recorded as filling Relay’s places have ended unseen THEN the press reads them first, and sends', async () => {
		const ended = Array.from({ length: 50 }, () =>
			job({ id: fakeUuid(), type: 'image.process', status: 'SUCCEEDED' }),
		);
		ended.forEach((each, at) =>
			recordSentJob('image.process', { id: each.id, status: 'QUEUED' }, [
				`SENT-${at}`,
			]),
		);
		const sent = serveJobs();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) =>
				new URL(request.url).searchParams.get('type') === 'image.process'
					? ok(page(ended))
					: undefined,
			),
		);
		const { user } = await renderPage(skus(2).map(todo));

		await user.click(selectAllBox());
		await user.click(screen.getByRole('button', { name: 'Process images' }));

		await expectOutcome(/^Image processing started for 2 products in 1 job\./);
		expect(sent).toMatchObject([{ type: 'image.process', skus: skus(2) }]);
	});
});
