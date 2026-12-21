import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppStore } from '@/app/store';

import type { Billing } from '@/entities/billing';
import type { Pipeline } from '@/entities/pipeline';

import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { deferred, settle } from '@/__tests__/async';
import { billing, BILLING_STATES, job, pipeline } from '@/__tests__/fixtures';
import {
	installNodeFormData,
	renderWithProviders,
	signedInState,
} from '@/__tests__/test-utils';

import { SAMPLE_CSV_FILE_NAME, SAMPLE_CSV_HREF } from '../config';
import { NewImportPage } from './new-import';

const router = vi.hoisted(() => ({
	push: vi.fn<(href: string) => void>(),
	replace: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

function serveCurrentPipeline(current: Pipeline): void {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () =>
			ok(
				page([
					job({
						type: 'import.csv',
						status: 'SUCCEEDED',
						pipelineId: current.id,
					}),
				]),
			),
		),
		http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(current.id)}`, () =>
			ok(current),
		),
	);
}

function serveBilling(answer: () => Billing | Response): {
	reads: () => number;
} {
	let reads = 0;
	server.use(
		http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () => {
			reads += 1;
			const answered = answer();
			return answered instanceof Response ? answered : ok(answered);
		}),
	);
	return { reads: () => reads };
}

const withProducts = (state: Billing, products: number): Billing =>
	billing({ ...state, usage: { ...state.usage, products } });

function renderPage() {
	const user = userEvent.setup();
	return {
		...renderWithProviders(<NewImportPage />, {
			preloadedState: signedInState(),
		}),
		user,
	};
}

const settled = (
	store: AppStore,
	endpoint: string,
	status: 'fulfilled' | 'rejected',
) =>
	waitFor(() =>
		expect(
			Object.values(store.getState().api.queries).some(
				(query) => query?.endpointName === endpoint && query.status === status,
			),
		).toBe(true),
	);

const sampleFile = () =>
	new File(
		[readFileSync(join(process.cwd(), 'public', SAMPLE_CSV_HREF))],
		SAMPLE_CSV_FILE_NAME,
		{ type: 'text/csv' },
	);

async function chooseSample(user: ReturnType<typeof userEvent.setup>) {
	await user.upload(
		screen.getByLabelText(/Drop a CSV file here/),
		sampleFile(),
	);
	await screen.findByRole('table');
}

const enrichButton = () =>
	screen.getByRole('button', { name: 'Import and enrich' });
const importOnlyButton = () =>
	screen.getByRole('button', { name: 'Import only' });
const runningPipelineLink = () =>
	screen.queryByRole('link', { name: 'Open the running pipeline' });
const runningHint = () => screen.queryByText(/A pipeline is already running/);

beforeEach(async () => {
	// The check reads the file with arrayBuffer(), which jsdom's Blob lacks.
	await installNodeFormData();
	router.push.mockReset();
	serveBilling(() => BILLING_STATES.freeNeverSubscribed);
});

describe('NewImportPage', () => {
	it('WHEN a pipeline is running THEN the hint links to it before any file is chosen, Import and enrich is held and Import only is not', async () => {
		const running = pipeline({ status: 'RUNNING' });
		serveCurrentPipeline(running);
		const { user } = renderPage();

		expect(
			await screen.findByRole('link', { name: 'Open the running pipeline' }),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(running.id));
		expect(runningHint()).toBeVisible();

		await chooseSample(user);

		expect(enrichButton()).toHaveAttribute('aria-disabled', 'true');
		expect(enrichButton()).toHaveAccessibleDescription(
			/A pipeline is already running/,
		);
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the newest pipeline has finished THEN no hint shows and both choices turn on for a file', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		const { store, user } = renderPage();
		await settled(store, 'getPipeline', 'fulfilled');

		await chooseSample(user);

		expect(runningHint()).toBeNull();
		expect(runningPipelineLink()).toBeNull();
		expect(screen.getByText(/Import only imports them\./)).toBeVisible();
		expect(enrichButton()).toHaveAttribute('aria-disabled', 'false');
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the running-pipeline lookup has not answered yet THEN nothing is held', async () => {
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.LIST}`,
				() => new Promise<never>(() => {}),
			),
		);
		const { user } = renderPage();

		await chooseSample(user);

		expect(runningHint()).toBeNull();
		expect(enrichButton()).toHaveAttribute('aria-disabled', 'false');
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the running-pipeline lookup fails THEN nothing is held', async () => {
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () =>
				fail(500, 'INTERNAL_ERROR', 'Internal server error'),
			),
		);
		const { store, user } = renderPage();
		await settled(store, 'getJobs', 'rejected');

		await chooseSample(user);

		expect(runningHint()).toBeNull();
		expect(enrichButton()).toHaveAttribute('aria-disabled', 'false');
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the page opens THEN the file guidance names the required and optional columns and the key formats, and links to the sample CSV as a download', () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		renderPage();

		const rules = screen.getByRole('region', { name: 'What the file needs' });
		const sample = within(rules).getByRole('link', {
			name: 'Download the sample CSV',
		});
		expect(sample).toHaveAttribute(
			'href',
			'/samples/relay-sample-products.csv',
		);
		expect(sample).toHaveAttribute('download', 'relay-sample-products.csv');
		const definitions = within(rules)
			.getAllByRole('definition')
			.map((definition) => definition.textContent);
		expect(definitions.slice(0, 2)).toStrictEqual([
			'skunamepricecurrency',
			'descriptionimageUrl',
		]);
		expect(
			within(rules).getByText('Like 19.99, with no thousands separators'),
		).toBeVisible();
	});

	it('WHEN the page opens THEN Importing again says what a second import updates, and that Import and enrich sends every product not yet enriched as it is now, which may cost', () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		renderPage();

		const notes = screen.getByRole('region', { name: 'Importing again' });
		expect(
			within(notes).getByText(
				'Products missing from the file are never deleted.',
			),
		).toBeVisible();
		expect(
			within(notes).getByText(
				/^Import and enrich skips the products already enriched and imaged as they are now\. Every other product in the file goes through: new ones, ones never enriched/,
			),
		).toBeVisible();
		expect(
			within(notes).getByText(/their enrichment is paid for\.$/),
		).toBeVisible();
	});

	it('WHEN File rules is opened THEN the detailed rules show, word for word', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		const { user } = renderPage();

		const rules = screen.getByRole('region', { name: 'What the file needs' });
		const rule = within(rules).getByText(/^price is written like 19\.99/);
		expect(rule).not.toBeVisible();

		await user.click(within(rules).getByText('File rules'));

		expect(rule).toBeVisible();
		expect(
			within(rules).getByText(/^imageUrl is a public http or https link/),
		).toBeVisible();
	});
});

describe('NewImportPage: the plan’s store limit', () => {
	const ROWS_HINT =
		/^Rows past your plan's [\d,]+ are skipped and listed in the error report\.$/;

	const storeLine = () => screen.queryByText(/products in your store\./);
	const rowsHint = () => screen.queryByText(ROWS_HINT);

	it('WHEN the account is on Free THEN "{used} of {limit} products in your store." shows above the upload, with an upgrade link to billing', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		renderPage();

		const line = await screen.findByText(/products in your store\./);
		expect(line).toHaveTextContent(
			'312 of 500 products in your store. Upgrade to Pro for 5,000 products.',
		);
		expect(
			within(line).getByRole('link', {
				name: 'Upgrade to Pro for 5,000 products',
			}),
		).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);
		expect(
			line.compareDocumentPosition(
				screen.getByLabelText(/Drop a CSV file here/),
			) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	it('WHEN the account is on Pro THEN the line counts against Pro’s limit from GET /billing, with no upgrade link', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		serveBilling(() => withProducts(BILLING_STATES.proRenewing, 1_234));
		renderPage();

		const line = await screen.findByText(/products in your store\./);
		expect(line).toHaveTextContent(/^1,234 of 5,000 products in your store\.$/);
		expect(within(line).queryByRole('link')).not.toBeInTheDocument();
	});

	it('WHEN billing is off on the server THEN the line shows on Free with no upgrade link', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		serveBilling(() => BILLING_STATES.off);
		renderPage();

		const line = await screen.findByText(/products in your store\./);
		expect(line).toHaveTextContent(/^312 of 500 products in your store\.$/);
		expect(within(line).queryByRole('link')).not.toBeInTheDocument();
	});

	it('WHEN the checked file’s rows fit in the store THEN no hint about skipped rows', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		const { user } = renderPage();
		await screen.findByText(/products in your store\./);

		await chooseSample(user);

		expect(rowsHint()).not.toBeInTheDocument();
	});

	it.each([
		['Free', withProducts(BILLING_STATES.freeNeverSubscribed, 495), '500'],
		['Pro', withProducts(BILLING_STATES.proRenewing, 4_995), '5,000'],
	])(
		'WHEN on %s the store’s products and the sample’s 10 rows go past the limit THEN the hint names the plan’s %s',
		async (_plan, state, limit) => {
			serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
			serveBilling(() => state);
			const { user } = renderPage();
			await screen.findByText(/products in your store\./);

			await chooseSample(user);

			expect(
				screen.getByText(
					`Rows past your plan's ${limit} are skipped and listed in the error report.`,
				),
			).toBeVisible();
			expect(enrichButton()).toHaveAccessibleDescription(ROWS_HINT);
		},
	);

	it('WHEN the store already holds more than Free allows, after a move from Pro THEN the line says so and any file brings the hint', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		serveBilling(() => withProducts(BILLING_STATES.freeAfterPro, 3_000));
		const { user } = renderPage();

		expect(
			await screen.findByText(/^3,000 of 500 products in your store\./),
		).toBeVisible();
		await chooseSample(user);
		expect(rowsHint()).toBeVisible();
	});

	it('WHEN GET /billing has not answered yet THEN neither the line nor the hint shows, and the file can still be started', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		const held = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, async () => {
				await held.promise;
				return ok(withProducts(BILLING_STATES.freeNeverSubscribed, 500));
			}),
		);
		const { user } = renderPage();

		await chooseSample(user);

		expect(storeLine()).not.toBeInTheDocument();
		expect(rowsHint()).not.toBeInTheDocument();
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');

		held.resolve();
		expect(await screen.findByText(ROWS_HINT)).toBeVisible();
	});

	it('WHEN GET /billing fails THEN neither the line nor the hint shows, and no error: the import doesn’t depend on it', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		const billingReads = serveBilling(() =>
			fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		);
		const { user } = renderPage();
		await waitFor(() => expect(billingReads.reads()).toBe(1));
		await act(settle);

		await chooseSample(user);

		expect(storeLine()).not.toBeInTheDocument();
		expect(rowsHint()).not.toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN File rules is opened THEN they say the store holds what the plan allows, with no fixed number', async () => {
		serveCurrentPipeline(pipeline({ status: 'COMPLETED' }));
		const { user } = renderPage();

		const rules = screen.getByRole('region', { name: 'What the file needs' });
		await user.click(within(rules).getByText('File rules'));
		expect(
			within(rules).getByText(
				'Your store holds as many products as your plan allows: rows past that are skipped as invalid, and the error report says why.',
			),
		).toBeVisible();
		expect(within(rules).queryByText(/5 000 products/)).not.toBeInTheDocument();
	});
});
