import type { Page } from '@playwright/test';
import path from 'node:path';

import { expectNoAxeViolations, THEMES } from './support/axe';
import { API_URL, RUN_IMPORT } from './support/env';
import { expect, signIn, test } from './support/fixtures';
import { mainNav, pageHeading } from './support/locators';

const SAMPLE_CSV = path.join(
	__dirname,
	'..',
	'public',
	'samples',
	'relay-sample-products.csv',
);

const SAMPLE_SKUS = 10;

const PIPELINE_TIMEOUT = 180_000;

const MOSTLY_INVALID_CSV = [
	'sku,name,price,currency',
	'E2E-BAD-1,Not a price,free,EUR',
	'E2E-BAD-2,Not a price,cheap,EUR',
	'E2E-BAD-3,Not a price,ten euros,EUR',
	'E2E-BAD-4,Not a price,n/a,EUR',
].join('\n');

const stage = (page: Page, title: string) =>
	page
		.getByRole('list', { name: 'Pipeline stages' })
		.getByRole('listitem')
		.filter({ has: page.getByText(title, { exact: true }) });

async function chooseFile(
	page: Page,
	file: string | { name: string; mimeType: string; buffer: Buffer },
): Promise<void> {
	await page.goto('/imports/new');
	await page
		.getByLabel(/Drop a CSV file here, or choose one/)
		.setInputFiles(file);
}

test.describe('Import', () => {
	test.skip(
		!RUN_IMPORT,
		'Set E2E_RUN_IMPORT=1: an import spends one of the day’s 20 upload slips and writes to the S3 bucket.',
	);
	test.describe.configure({ timeout: 300_000 });

	test('WHEN the sample CSV is imported with "Import and enrich" THEN its stages reach Completed live, its products show with thumbnails and narrow to a price range, and Imports, Pipelines and the overview list it', async ({
		page,
		account,
		browserName,
	}, testInfo) => {
		await signIn(page, account);
		await chooseFile(page, SAMPLE_CSV);
		await expect(
			page.getByText('relay-sample-products.csv', { exact: true }),
		).toBeVisible();
		// A new account on Free, with billing off in the stack: no upgrade link.
		const store = page.getByText('0 of 500 products in your store.', {
			exact: true,
		});
		await expect(store).toBeVisible();
		await expect(store.getByRole('link')).toHaveCount(0);

		await page.getByRole('button', { name: 'Import and enrich' }).click();

		await expect(page).toHaveURL(/\/pipelines\/[0-9a-f-]{36}$/, {
			timeout: 60_000,
		});
		const pipelineUrl = new URL(page.url()).pathname;
		await expect(pageHeading(page, 'Pipeline')).toBeVisible();
		await expect(stage(page, 'Summary')).toContainText('Done', {
			timeout: PIPELINE_TIMEOUT,
		});
		await expect(
			page.locator('header').filter({ has: pageHeading(page, 'Pipeline') }),
		).toContainText('Completed');
		await expect(stage(page, 'Import')).toContainText('Done');
		await expect(stage(page, 'AI enrichment')).toContainText('Done');
		await expect(stage(page, 'Images')).toContainText('Done');
		if (browserName === 'chromium') {
			for (const theme of THEMES) {
				await page.emulateMedia({ colorScheme: theme });
				await expectNoAxeViolations(page, testInfo, 'Pipeline', theme);
			}
		}

		await mainNav(page).getByRole('link', { name: 'Products' }).click();
		const products = page
			.getByRole('table', { name: 'Products' })
			.getByRole('row')
			.filter({ hasText: /RELAY-/ });
		await expect(products).toHaveCount(SAMPLE_SKUS);
		await expect(products.getByText('Ready', { exact: true })).toHaveCount(
			SAMPLE_SKUS,
			{ timeout: 60_000 },
		);
		const thumbnails = products.locator('img');
		await expect(thumbnails).toHaveCount(SAMPLE_SKUS);
		for (const thumbnail of await thumbnails.all()) {
			await expect
				.poll(() =>
					thumbnail.evaluate(
						(img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
					),
				)
				.toBe(true);
		}

		const filtered = page.waitForResponse((response) => {
			const url = new URL(response.url());
			return (
				response.request().method() === 'GET' &&
				response.url().startsWith(`${API_URL}/products?`) &&
				url.searchParams.get('priceMin') === '10000' &&
				url.searchParams.get('priceMax') === '13000'
			);
		});
		await page.getByLabel('Min price', { exact: true }).fill('100');
		const maxPrice = page.getByLabel('Max price', { exact: true });
		await maxPrice.fill('130');
		await maxPrice.press('Enter');
		expect((await filtered).status()).toBe(200);
		await expect(products).toHaveCount(2);
		await expect(products).toContainText([
			'RELAY-CAMERA-005',
			'RELAY-RUNNER-010',
		]);

		await mainNav(page).getByRole('link', { name: 'Imports' }).click();
		const imports = page
			.getByRole('table', { name: 'Imports' })
			.getByRole('row');
		const imported = imports.filter({ hasText: 'Import and enrich' });
		await expect(imported).toHaveCount(1);
		await expect(imported).toContainText('Completed');
		await expect(
			imported.getByRole('link', { name: 'View pipeline' }),
		).toHaveAttribute('href', pipelineUrl);

		await mainNav(page).getByRole('link', { name: 'Pipelines' }).click();
		const viewRun = page.getByRole('link', { name: /^View pipeline/ });
		const runs = page
			.getByRole('table', { name: 'Pipelines' })
			.getByRole('row')
			.filter({ has: viewRun });
		await expect(runs).toHaveCount(1);
		await expect(runs.getByRole('cell').nth(1)).toHaveText('Completed');
		await expect(runs.getByRole('cell').nth(3)).toHaveText(`${SAMPLE_SKUS}`);
		await expect(
			runs.getByRole('img', {
				name: /^Import: Done\. .+ Summary: Done, recorded the pipeline as completed\.$/,
			}),
		).toBeVisible();
		await expect(
			runs.getByRole('link', { name: /^View pipeline/ }),
		).toHaveAttribute('href', pipelineUrl);

		await mainNav(page).getByRole('link', { name: 'Overview' }).click();
		const current = page.getByRole('region', { name: 'Latest pipeline' });
		await expect(current).toContainText('Completed');
		await expect(
			current.getByRole('link', { name: 'View pipeline' }),
		).toHaveAttribute('href', pipelineUrl);
	});

	test('WHEN an import of mostly bad rows fails and Start over is pressed THEN it is queued to start over from the first row and fails again', async ({
		page,
		account,
		relay,
	}) => {
		await signIn(page, account);
		await chooseFile(page, {
			name: 'mostly-invalid.csv',
			mimeType: 'text/csv',
			buffer: Buffer.from(MOSTLY_INVALID_CSV),
		});
		await expect(
			page.getByText('mostly-invalid.csv', { exact: true }),
		).toBeVisible();

		await page.getByRole('button', { name: 'Import only' }).click();

		await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/, { timeout: 60_000 });
		const jobId = new URL(page.url()).pathname.split('/').at(-1) ?? '';
		const main = page.getByRole('main');
		await expect(pageHeading(page, 'Import')).toBeVisible();
		await expect(main.getByText('Failed', { exact: true })).toBeVisible({
			timeout: 60_000,
		});
		await expect(
			page.getByText(
				'Most of the first rows are invalid: this is probably the wrong file.',
			),
		).toBeVisible();

		const firstRun = await relay.getJob(jobId);

		const retried = page.waitForResponse(
			(response) =>
				response.request().method() === 'POST' &&
				response.url().startsWith(`${API_URL}/jobs/${jobId}/retry`),
		);
		await page.getByRole('button', { name: 'Start over' }).click();

		const answer = await retried;
		expect(new URL(answer.url()).searchParams.get('from')).toBe('start');
		expect(answer.status()).toBe(202);
		expect((await answer.json()).data).toMatchObject({
			status: 'QUEUED',
			attempts: 0,
		});
		await expect(
			page.getByText('Queued to start over from the first row.'),
		).toBeVisible();

		// An idle worker fails it again within milliseconds: only its new finish time tells the runs apart.
		await expect
			.poll(
				async () => {
					const job = await relay.getJob(jobId);
					return (
						job.status === 'DEAD_LETTERED' &&
						Date.parse(job.finishedAt ?? '') >
							Date.parse(firstRun.finishedAt ?? '')
					);
				},
				{ timeout: 60_000 },
			)
			.toBe(true);
		const secondRun = await relay.getJob(jobId);
		expect(secondRun.attempts).toBe(1);
		expect(secondRun.error?.code).toBe(firstRun.error?.code);
		await expect(main.getByText('Failed', { exact: true })).toBeVisible();
		await expect(
			page.getByText(
				'Most of the first rows are invalid: this is probably the wrong file.',
			),
		).toBeVisible();
	});
});
