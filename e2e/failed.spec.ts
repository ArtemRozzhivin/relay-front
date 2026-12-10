import type { Page } from '@playwright/test';

import { expect, signIn, test } from './support/fixtures';

const GAVE_UP = 'Gave up after retries';

// Retry all leaves out the jobs that finished in the 10 seconds before it is pressed.
const RETRY_ALL_SKIPS_MS = 10_000;

const failedRows = (page: Page) =>
	page
		.getByRole('table', { name: 'Failed jobs' })
		.getByRole('row')
		.filter({ has: page.getByRole('link', { name: 'Mock job' }) });

test.describe('Failed jobs', () => {
	test('WHEN mock jobs fail for good THEN Failed jobs groups them under their reason, with its count', async ({
		page,
		account,
		relay,
	}) => {
		await relay.failedMockJobs(3);
		await signIn(page, account);

		await page.goto('/failed');

		await expect(
			page.getByRole('heading', { level: 1, name: 'Failed jobs' }),
		).toBeVisible();
		await expect(
			page.getByRole('tab', { name: "Can't be fixed by retrying" }),
		).toHaveAttribute('aria-selected', 'true');
		await expect(
			page.getByText('No failed jobs for this reason'),
		).toBeVisible();
		await expect(page.getByRole('tab', { name: `${GAVE_UP} 3` })).toBeVisible();

		await page.getByRole('tab', { name: `${GAVE_UP} 3` }).click();

		await expect(page).toHaveURL(/errorCode=ATTEMPTS_EXHAUSTED/);
		await expect(failedRows(page)).toHaveCount(3);
		await expect(failedRows(page).first()).toContainText(GAVE_UP);
		await expect(failedRows(page).first()).toContainText(
			'Mock job failed on purpose',
		);
		await expect(failedRows(page).first()).toContainText('1 of 1');
	});

	test('WHEN Retry is pressed on one failed job THEN it is queued to run again and leaves the list', async ({
		page,
		account,
		relay,
	}) => {
		const failed = await relay.failedMockJobs(2, { durationMs: 10_000 });
		await signIn(page, account);
		await page.goto('/failed?errorCode=ATTEMPTS_EXHAUSTED');
		await expect(failedRows(page)).toHaveCount(2);

		await failedRows(page)
			.first()
			.getByRole('button', { name: 'Retry' })
			.click();

		await expect(page.getByText('Queued to run again.')).toBeVisible();
		await expect(failedRows(page)).toHaveCount(1);
		const statuses = await Promise.all(
			failed.map(async ({ id }) => (await relay.getJob(id)).status),
		);
		expect(
			statuses.filter((status) => status === 'DEAD_LETTERED'),
		).toHaveLength(1);
	});

	test('WHEN Retry all is confirmed THEN every failed job of the tab is retried', async ({
		page,
		account,
		relay,
	}) => {
		const failed = await relay.failedMockJobs(3, { durationMs: 10_000 });
		await signIn(page, account);
		await page.goto('/failed?errorCode=ATTEMPTS_EXHAUSTED');
		await expect(failedRows(page)).toHaveCount(3);

		const lastFinishedAt = Math.max(
			...failed.map(({ finishedAt }) => Date.parse(finishedAt ?? '')),
		);
		await expect
			.poll(() => Date.now() - lastFinishedAt, { timeout: 30_000 })
			.toBeGreaterThan(RETRY_ALL_SKIPS_MS + 1_000);
		await page.getByRole('button', { name: 'Retry all' }).click();

		const dialog = page.getByRole('dialog', { name: 'Retry 3 failed jobs?' });
		await expect(dialog).toContainText('Each job resumes where it stopped.');
		await dialog.getByRole('button', { name: 'Start retrying' }).click();

		await expect(page.getByText('Retried 3 failed jobs.')).toBeVisible();
		await expect(failedRows(page)).toHaveCount(0);
		for (const { id } of failed) {
			await expect
				.poll(async () => (await relay.getJob(id)).status)
				.toMatch(/^(QUEUED|RUNNING)$/);
		}
	});
});
