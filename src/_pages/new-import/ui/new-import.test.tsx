import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppStore } from '@/app/store';

import type { Pipeline } from '@/entities/pipeline';

import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { job, pipeline } from '@/__tests__/fixtures';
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

	it('WHEN the page opens THEN it links to the sample CSV, as a download, beside the CSV rules', () => {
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
		expect(
			within(rules).getByText(/price is written like 19\.99/),
		).toBeVisible();
		expect(
			within(rules).getByText(/their categorising is paid for again/),
		).toBeVisible();
	});
});
