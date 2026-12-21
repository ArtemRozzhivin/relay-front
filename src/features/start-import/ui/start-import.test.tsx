import { Activity } from 'react';
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { deferred, settle, waitForCountdown } from '@/__tests__/async';
import { fakeUuid, startedPipeline, uploadSlip } from '@/__tests__/fixtures';
import {
	installNodeFormData,
	renderWithProviders,
	signedInState,
} from '@/__tests__/test-utils';

import { StartImport, type StoreCapacity } from './start-import';

const router = vi.hoisted(() => ({
	push: vi.fn<(href: string) => void>(),
	replace: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

const BUCKET_URL = 'https://bucket.test/';

const csvFile = () =>
	new File(
		['sku,name,price,currency,description\nA-1,<b>Mug</b>,9.50,EUR,Blue\n'],
		'products.csv',
		{ type: 'text/csv' },
	);

function answerFlow({
	slip = () => ok(uploadSlip({ url: BUCKET_URL })),
	pipelines = () => ok(startedPipeline(), { status: 202 }),
}: {
	slip?: () => Response | Promise<Response>;
	pipelines?: () => Response | Promise<Response>;
} = {}) {
	const sent: string[] = [];
	server.use(
		http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, () => {
			sent.push('slip');
			return slip();
		}),
		http.post(BUCKET_URL, () => {
			sent.push('bucket');
			return new HttpResponse(null, { status: 204 });
		}),
		http.post(`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`, () => {
			sent.push('pipelines');
			return pipelines();
		}),
		http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, () => {
			sent.push('jobs');
			return HttpResponse.error();
		}),
	);
	return sent;
}

function renderStartImport(runningPipelineId: string | null = null) {
	return renderWithProviders(
		<StartImport runningPipelineId={runningPipelineId} />,
		{ preloadedState: signedInState() },
	);
}

const fileInput = () => screen.getByLabelText(/Drop a CSV file here/);
const enrichButton = () =>
	screen.getByRole('button', { name: 'Import and enrich' });
const importOnlyButton = () =>
	screen.getByRole('button', { name: 'Import only' });

beforeEach(async () => {
	// The check reads the file with arrayBuffer(), which jsdom's Blob lacks.
	await installNodeFormData();
	router.push.mockReset();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('StartImport: rows past the plan’s store limit', () => {
	const ROWS_HINT =
		"Rows past your plan's 500 are skipped and listed in the error report.";

	const threeRows = () =>
		new File(
			[
				'sku,name,price,currency\nA-1,Mug,9.50,EUR\n\nA-2,Cup,4.00,EUR\nA-3,"Bowl\nwith a lid",6.00,EUR\n',
			],
			'products.csv',
			{ type: 'text/csv' },
		);

	async function checkThreeRows(
		storeCapacity: StoreCapacity | null,
		runningPipelineId: string | null = null,
	) {
		const user = userEvent.setup();
		renderWithProviders(
			<StartImport
				runningPipelineId={runningPipelineId}
				storeCapacity={storeCapacity}
			/>,
			{ preloadedState: signedInState() },
		);
		await user.upload(fileInput(), threeRows());
		await screen.findByRole('table');
	}

	it('WHEN the store’s products and the file’s rows go past the plan’s limit THEN the hint shows under the preview and describes both choices', async () => {
		await checkThreeRows({ products: 498, limit: 500 });

		expect(screen.getByText(ROWS_HINT)).toBeVisible();
		expect(enrichButton()).toHaveAccessibleDescription(ROWS_HINT);
		expect(importOnlyButton()).toHaveAccessibleDescription(ROWS_HINT);
	});

	it('WHEN they reach the limit exactly THEN no hint: every row fits', async () => {
		await checkThreeRows({ products: 497, limit: 500 });

		expect(screen.queryByText(ROWS_HINT)).not.toBeInTheDocument();
		expect(enrichButton()).not.toHaveAccessibleDescription();
		expect(importOnlyButton()).not.toHaveAccessibleDescription();
	});

	it('WHEN the store already holds more than the limit, after a move to Free THEN any row brings the hint', async () => {
		await checkThreeRows({ products: 3_000, limit: 500 });

		expect(screen.getByText(ROWS_HINT)).toBeVisible();
	});

	it('WHEN the limit is Pro’s THEN the hint names it as 5,000', async () => {
		await checkThreeRows({ products: 4_999, limit: 5_000 });

		expect(
			screen.getByText(
				"Rows past your plan's 5,000 are skipped and listed in the error report.",
			),
		).toBeVisible();
	});

	it.each([
		[1_000, true],
		[999, false],
	])(
		'WHEN a file past the 64 KiB read is estimated at 4,001 rows and the store holds %i of 5,000 THEN the hint shows: %s',
		async (products, shown) => {
			const user = userEvent.setup();
			const row = 'A-0001,Mug,9.50,EUR\n';
			renderWithProviders(
				<StartImport storeCapacity={{ products, limit: 5_000 }} />,
				{ preloadedState: signedInState() },
			);

			await user.upload(
				fileInput(),
				new File(
					['sku,name,price,currency\n', row.repeat(4_000) + row],
					'big.csv',
					{
						type: 'text/csv',
					},
				),
			);
			await screen.findByRole('table');

			expect(screen.queryByText(/Rows past your plan's 5,000/) !== null).toBe(
				shown,
			);
		},
	);

	it('WHEN the store’s capacity isn’t known THEN no hint, however full the store may be', async () => {
		await checkThreeRows(null);

		expect(screen.queryByText(/Rows past your plan/)).not.toBeInTheDocument();
	});

	it('WHEN a pipeline is running too THEN Import and enrich is described by both hints', async () => {
		await checkThreeRows({ products: 500, limit: 500 }, fakeUuid());

		expect(enrichButton()).toHaveAccessibleDescription(
			`A pipeline is already running: Import and enrich waits until it finishes. Import only still works. Open the running pipeline ${ROWS_HINT}`,
		);
	});

	it('WHEN no file is checked yet THEN no hint, even with the store full', () => {
		renderWithProviders(
			<StartImport storeCapacity={{ products: 500, limit: 500 }} />,
			{ preloadedState: signedInState() },
		);

		expect(screen.queryByText(/Rows past your plan/)).not.toBeInTheDocument();
	});
});

describe('StartImport', () => {
	it('WHEN the drop zone is reached with the keyboard and a file is chosen THEN the preview shows its cells as text and both choices turn on', async () => {
		const user = userEvent.setup();
		renderStartImport();
		expect(enrichButton()).toHaveAttribute('aria-disabled', 'true');
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'true');

		await user.tab();
		expect(fileInput()).toHaveFocus();
		await user.upload(fileInput(), csvFile());

		const table = await screen.findByRole('table');
		expect(
			screen.getByRole('columnheader', { name: 'Description' }),
		).toBeInTheDocument();
		expect(screen.getByRole('cell', { name: '<b>Mug</b>' })).toBeVisible();
		expect(table.querySelector('b')).toBeNull();
		expect(screen.getByText('products.csv')).toBeInTheDocument();
		expect(enrichButton()).toHaveAttribute('aria-disabled', 'false');
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the drop zone is read THEN its title is its name and its hint its description, each read once', () => {
		renderStartImport();

		expect(fileInput()).toHaveAccessibleName(
			'Drop a CSV file here, or choose one',
		);
		expect(fileInput()).toHaveAccessibleDescription(
			'One .csv file with a header row, up to 50 MB.',
		);
	});

	it('WHEN a file passes the check THEN the status names it and says what to do next, and the file control is described by its name', async () => {
		const user = userEvent.setup();
		renderStartImport();

		await user.upload(fileInput(), csvFile());

		const line = await screen.findByText(
			'File checked: products.csv. Choose Import and enrich or Import only.',
		);
		expect(line.closest('[role="status"]')).not.toBeNull();
		expect(fileInput()).toHaveAccessibleDescription(
			'One .csv file with a header row, up to 50 MB. Chosen file: products.csv.',
		);
	});

	it('WHEN a file is previewed THEN it has one Preview landmark under a level-2 heading, and no cell keeps text in a tooltip only', async () => {
		const user = userEvent.setup();
		renderStartImport();

		await user.upload(fileInput(), csvFile());

		await screen.findByRole('table');
		expect(screen.getAllByRole('region', { name: 'Preview' })).toHaveLength(1);
		expect(
			screen.getByRole('heading', { level: 2, name: 'Preview' }),
		).toBeInTheDocument();
		for (const cell of [
			...screen.getAllByRole('columnheader'),
			...screen.getAllByRole('cell'),
		]) {
			expect(cell).not.toHaveAttribute('title');
		}
	});

	it('WHEN the header has 65 000 empty columns after the required ones THEN at most 24 columns render, with a note for the rest', async () => {
		const user = userEvent.setup();
		renderStartImport();

		await user.upload(
			fileInput(),
			new File(
				[`sku,name,price,currency${','.repeat(65_000)}\nA-1,Mug,9.50,EUR\n`],
				'wide.csv',
			),
		);

		await screen.findByRole('table');
		expect(screen.getAllByRole('columnheader').length).toBeLessThanOrEqual(24);
		expect(screen.getAllByRole('cell').length).toBeLessThanOrEqual(24);
		expect(screen.getByText('+ 64980 more columns')).toBeVisible();
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN a file is dropped THEN it is checked like a chosen one', async () => {
		renderStartImport();

		const zone = fileInput().closest('label');
		await act(async () => {
			fireEvent.drop(zone as HTMLElement, {
				dataTransfer: { files: [csvFile()] },
			});
		});

		expect(await screen.findByRole('table')).toBeInTheDocument();
	});

	it('WHEN a file is refused THEN its problem is announced and tied to the drop zone', async () => {
		const user = userEvent.setup({ applyAccept: false });
		renderStartImport();

		await user.upload(
			fileInput(),
			new File(['sku;name;price;currency\n'], 'products.csv'),
		);

		const problem = await screen.findByRole('alert');
		expect(problem).toHaveTextContent(
			'This file separates its columns with semicolons.',
		);
		expect(fileInput()).toHaveAttribute('aria-invalid', 'true');
		expect(fileInput().getAttribute('aria-describedby')).toContain(problem.id);
	});

	it('WHEN a pipeline is running THEN Import and enrich is off with a link to it over the hidden choices line, and Import only stays on', async () => {
		const user = userEvent.setup();
		const runningId = fakeUuid();
		renderStartImport(runningId);

		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');

		expect(enrichButton()).toHaveAttribute('aria-disabled', 'true');
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
		expect(
			screen.getByRole('link', { name: 'Open the running pipeline' }),
		).toHaveAttribute('href', ROUTING_PATH.PIPELINE_DETAILS(runningId));
		expect(enrichButton()).toHaveAccessibleDescription(
			/A pipeline is already running/,
		);
		expect(screen.getByText(/Import only imports them\./)).toHaveAttribute(
			'aria-hidden',
			'true',
		);
		expect(
			screen.getByText(
				'File checked: products.csv. Choose Import only: Import and enrich waits until the running pipeline finishes.',
			),
		).toBeVisible();
	});

	it('WHEN Start is clicked THEN both choices and the drop zone are off until the flow ends, and it opens the pipeline', async () => {
		let release!: () => void;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const started = startedPipeline();
		const sent = answerFlow({
			slip: async () => {
				await gate;
				return ok(uploadSlip({ url: BUCKET_URL }));
			},
			pipelines: () => ok(started, { status: 202 }),
		});
		const user = userEvent.setup();
		renderStartImport();
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');

		await user.click(enrichButton());

		expect(await screen.findByText('Getting an upload link…')).toBeVisible();
		expect(enrichButton()).toHaveAttribute('aria-disabled', 'true');
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'true');
		expect(fileInput()).toBeDisabled();
		await user.click(importOnlyButton());
		release();
		await waitFor(() =>
			expect(router.push).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.PIPELINE_DETAILS(started.id),
			),
		);
		expect(sent).toStrictEqual(['slip', 'bucket', 'pipelines']);
	});

	it('WHEN the submit gets no answer THEN it says so as an error, offers only Try again, and Try again resends without uploading', async () => {
		let attempts = 0;
		const started = startedPipeline();
		const sent = answerFlow({
			pipelines: () =>
				(attempts += 1) === 1
					? HttpResponse.error()
					: ok({ ...started, replayed: true }, { status: 202 }),
		});
		const user = userEvent.setup();
		renderStartImport();
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');

		await user.click(enrichButton());

		const failure = await screen.findByRole('alert');
		expect(failure).toHaveTextContent(
			"Can't reach Relay. Check your connection.",
		);
		expect(failure).toHaveAttribute('data-tone', 'destructive');
		expect(enrichButton()).toHaveAttribute('aria-disabled', 'true');
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'true');
		await user.click(screen.getByRole('button', { name: 'Try again' }));
		await waitFor(() =>
			expect(router.push).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.PIPELINE_DETAILS(started.id),
			),
		);
		expect(sent).toStrictEqual(['slip', 'bucket', 'pipelines', 'pipelines']);
	});

	it('WHEN another file is chosen after the submit got no answer THEN a warning links to Jobs and Start comes back', async () => {
		answerFlow({ pipelines: () => HttpResponse.error() });
		const user = userEvent.setup();
		renderStartImport();
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');
		await user.click(enrichButton());
		await screen.findByRole('button', { name: 'Try again' });

		await user.upload(
			fileInput(),
			new File(['sku,name,price,currency\nB-2,Cup,4.00,EUR\n'], 'other.csv'),
		);

		const warning = await screen.findByRole('alert');
		expect(warning).toHaveTextContent(
			'Your last start may have gone through. Check Jobs before you start again.',
		);
		expect(screen.getByRole('link', { name: 'Jobs' })).toHaveAttribute(
			'href',
			ROUTING_PATH.JOBS,
		);
		await waitFor(() =>
			expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(
			screen.queryByRole('button', { name: 'Try again' }),
		).not.toBeInTheDocument();
	});

	it('WHEN a start is rate limited THEN the wait is announced once, its countdown ticks unannounced, and the end of the wait is read out', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		answerFlow({
			slip: () =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '3' },
				}),
		});
		const user = userEvent.setup();
		renderStartImport();
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');

		await user.click(importOnlyButton());

		const alert = await screen.findByRole('alert');
		const countdown = within(alert).getByText(
			'Too many requests — try again in 3 s.',
		);
		expect(countdown).toHaveAttribute('aria-live', 'off');
		await waitForCountdown();
		act(() => vi.advanceTimersByTime(1000));
		expect(countdown).toHaveTextContent(
			'Too many requests — try again in 2 s.',
		);
		expect(screen.queryByText('You can try again now.')).toBeNull();

		act(() => vi.advanceTimersByTime(2000));
		expect(screen.queryByRole('alert')).toBeNull();
		expect(
			screen
				.getAllByRole('status')
				.some((status) => status.textContent === 'You can try again now.'),
		).toBe(true);
	});

	it('WHEN Import only is pressed from the keyboard THEN it keeps focus through the run and ignores presses until the run ends', async () => {
		const slip = deferred();
		const sent = answerFlow({
			slip: async () => {
				await slip.promise;
				return ok(uploadSlip({ url: BUCKET_URL }));
			},
		});
		const user = userEvent.setup();
		renderStartImport();
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');

		importOnlyButton().focus();
		await user.keyboard('{Enter}');

		expect(await screen.findByText('Getting an upload link…')).toBeVisible();
		expect(importOnlyButton()).toHaveFocus();
		expect(importOnlyButton()).not.toBeDisabled();
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'true');
		await user.keyboard('{Enter}');
		slip.resolve();
		await screen.findByRole('alert');
		expect(sent).toStrictEqual(['slip', 'bucket', 'jobs']);
	});

	it('WHEN Try again is pressed THEN it stays on the page, with focus, until its resend is answered', async () => {
		const resend = deferred();
		let attempts = 0;
		const started = startedPipeline();
		answerFlow({
			pipelines: async () => {
				attempts += 1;
				if (attempts === 1) return HttpResponse.error();
				await resend.promise;
				return ok({ ...started, replayed: true }, { status: 202 });
			},
		});
		const user = userEvent.setup();
		renderStartImport();
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');
		await user.click(enrichButton());
		const tryAgain = await screen.findByRole('button', { name: 'Try again' });

		tryAgain.focus();
		await user.keyboard('{Enter}');

		expect(await screen.findByText('Starting the import…')).toBeVisible();
		expect(tryAgain).toBeInTheDocument();
		expect(tryAgain).toHaveFocus();
		expect(tryAgain).toHaveAttribute('aria-disabled', 'true');
		await user.keyboard('{Enter}');
		resend.resolve();
		await waitFor(() =>
			expect(router.push).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.PIPELINE_DETAILS(started.id),
			),
		);
		expect(attempts).toBe(2);
	});

	it('WHEN the resend is refused for good THEN Try again goes and focus lands on a start button, not the page', async () => {
		let attempts = 0;
		answerFlow({
			pipelines: () =>
				(attempts += 1) === 1
					? HttpResponse.error()
					: fail(422, 'UPLOAD_NOT_FOUND', 'Upload not found'),
		});
		const user = userEvent.setup();
		renderStartImport();
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');
		await user.click(enrichButton());
		(await screen.findByRole('button', { name: 'Try again' })).focus();

		await user.keyboard('{Enter}');

		await waitFor(() =>
			expect(
				screen.queryByRole('button', { name: 'Try again' }),
			).not.toBeInTheDocument(),
		);
		await waitFor(() => expect(importOnlyButton()).toHaveFocus());
	});

	it('WHEN Cancel upload is pressed THEN the upload stops, the page says quietly that the import wasn’t started, and focus stays on a control', async () => {
		const upload = deferred();
		server.use(
			http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, () =>
				ok(uploadSlip({ url: BUCKET_URL })),
			),
			http.post(BUCKET_URL, async () => {
				await upload.promise;
				return new HttpResponse(null, { status: 204 });
			}),
		);
		const user = userEvent.setup();
		renderStartImport();
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');
		await user.click(importOnlyButton());
		const cancel = await screen.findByRole('button', { name: 'Cancel upload' });

		cancel.focus();
		await user.keyboard('{Enter}');

		const cancelled = await screen.findByRole('alert');
		expect(cancelled).toHaveTextContent(
			"Upload cancelled: the import wasn't started.",
		);
		expect(cancelled).toHaveAttribute('data-tone', 'muted');
		expect(
			screen.queryByRole('button', { name: 'Cancel upload' }),
		).not.toBeInTheDocument();
		expect(screen.getByRole('table')).toBeInTheDocument();
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
		await waitFor(() => expect(document.activeElement).not.toBe(document.body));
		upload.resolve();
	});

	it('WHEN the screen is hidden mid-upload and shown again THEN the run is gone: nothing was submitted and the file can be started again', async () => {
		const upload = deferred();
		const sent: string[] = [];
		server.use(
			http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, () => {
				sent.push('slip');
				return ok(uploadSlip({ url: BUCKET_URL }));
			}),
			http.post(BUCKET_URL, async () => {
				sent.push('bucket');
				await upload.promise;
				return new HttpResponse(null, { status: 204 });
			}),
		);
		const user = userEvent.setup();
		const { rerender } = renderWithProviders(
			<Activity mode="visible">
				<StartImport />
			</Activity>,
			{ preloadedState: signedInState() },
		);
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');
		await user.click(importOnlyButton());
		await screen.findByText('Uploading the file…');

		rerender(
			<Activity mode="hidden">
				<StartImport />
			</Activity>,
		);
		upload.resolve();
		await act(settle);
		rerender(
			<Activity mode="visible">
				<StartImport />
			</Activity>,
		);

		expect(screen.queryByText('Uploading the file…')).toBeNull();
		expect(screen.getByRole('table')).toBeInTheDocument();
		expect(importOnlyButton()).toHaveAttribute('aria-disabled', 'false');
		expect(fileInput()).toBeEnabled();
		expect(sent).toStrictEqual(['slip', 'bucket']);
	});

	it('WHEN the screen is hidden while the submit is out and shown again THEN Start is back under the may-have-started warning', async () => {
		const submit = deferred();
		answerFlow({
			pipelines: async () => {
				await submit.promise;
				return ok(startedPipeline(), { status: 202 });
			},
		});
		const user = userEvent.setup();
		const { rerender } = renderWithProviders(
			<Activity mode="visible">
				<StartImport />
			</Activity>,
			{ preloadedState: signedInState() },
		);
		await user.upload(fileInput(), csvFile());
		await screen.findByRole('table');
		await user.click(enrichButton());
		await screen.findByText('Starting the import…');

		rerender(
			<Activity mode="hidden">
				<StartImport />
			</Activity>,
		);
		submit.resolve();
		await act(settle);
		rerender(
			<Activity mode="visible">
				<StartImport />
			</Activity>,
		);

		expect(screen.queryByText('Starting the import…')).toBeNull();
		expect(
			screen.getByText(/Your last start may have gone through/),
		).toBeVisible();
		expect(enrichButton()).toHaveAttribute('aria-disabled', 'false');
		expect(router.push).not.toHaveBeenCalled();
	});
});
