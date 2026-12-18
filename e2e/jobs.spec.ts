import type { Page } from '@playwright/test';

import { expect, signIn, test } from './support/fixtures';
import { jobRows, pageHeading } from './support/locators';
import { controlSocket } from './support/socket';

const LIVE_JOB_TIMEOUT = 60_000;

const connection = (page: Page) => page.getByRole('banner').getByRole('status');

const jobHeader = (page: Page) => page.getByRole('main');

test.describe('Jobs', () => {
	test('WHEN a mock job is submitted through the API THEN it appears on Jobs without a reload and reaches Done live', async ({
		page,
		account,
		relay,
	}) => {
		await signIn(page, account);
		await page.goto('/jobs');
		await expect(page.getByText('No jobs yet')).toBeVisible();
		await expect(connection(page)).toHaveText('Connection: Live');

		await relay.submitJob({
			type: 'MOCK',
			payload: { durationMs: 3000, steps: 3 },
		});

		const row = jobRows(page, 'Mock job');
		await expect(row).toHaveCount(1);
		await expect(row.getByText('Done', { exact: true })).toBeVisible({
			timeout: LIVE_JOB_TIMEOUT,
		});
		await expect(row).toContainText('3 of 3');
		await expect(row).toContainText('1 of 5');
	});

	test('WHEN a job is opened THEN its page shows it and follows it live until it is Done', async ({
		page,
		account,
		relay,
	}) => {
		const job = await relay.submitJob({
			type: 'MOCK',
			payload: { durationMs: 4000, steps: 4 },
		});
		await signIn(page, account);

		await page.goto(`/jobs/${job.id}`);

		await expect(pageHeading(page, 'Mock job')).toBeVisible();
		const details = page.getByRole('region', { name: 'Details' });
		await expect(details).toContainText(job.correlationId);
		await expect(page.getByRole('region', { name: 'Input' })).toBeVisible();
		await expect(
			jobHeader(page).getByText('Done', { exact: true }),
		).toBeVisible({ timeout: LIVE_JOB_TIMEOUT });
		await expect(details.getByText('Finished')).toBeVisible();
		await expect(details.getByText('Took')).toBeVisible();
		await expect(page.getByRole('region', { name: 'Result' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
	});

	test('WHEN Cancel is pressed on a running long mock job THEN it stops at the next safe point and ends Cancelled', async ({
		page,
		account,
		relay,
	}) => {
		const job = await relay.submitJob({
			type: 'MOCK',
			payload: { durationMs: 60_000, steps: 60 },
		});
		await signIn(page, account);
		await page.goto(`/jobs/${job.id}`);
		await expect(
			jobHeader(page).getByText('Running', { exact: true }),
		).toBeVisible({ timeout: LIVE_JOB_TIMEOUT });
		// The first progress adds a row above Cancel; a press as it lands hits where the button was.
		await expect(
			jobHeader(page).getByRole('progressbar', { name: 'Progress' }),
		).toBeVisible();

		await page.getByRole('button', { name: 'Cancel' }).click();

		await expect(
			page.getByText('Stopping at the next safe point.'),
		).toBeVisible();
		await expect(
			jobHeader(page).getByText('Cancelled', { exact: true }),
		).toBeVisible();
		await expect(jobHeader(page)).toContainText('Stopped at');
		await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
	});

	test('WHEN Retry is pressed on a failed job THEN it is queued to run again and runs once more', async ({
		page,
		account,
		relay,
	}) => {
		const [job] = await relay.failedMockJobs(1, { durationMs: 3000 });
		await signIn(page, account);
		await page.goto(`/jobs/${job.id}`);
		await expect(
			jobHeader(page).getByText('Failed', { exact: true }),
		).toBeVisible();
		await expect(page.getByText('Gave up after retries')).toBeVisible();

		await page.getByRole('button', { name: 'Retry' }).click();

		await expect(page.getByText('Queued to run again.')).toBeVisible();
		await expect(
			jobHeader(page).getByText(/^(Waiting|Running)$/),
		).toBeVisible();
		await expect(page.getByRole('button', { name: 'Retry' })).toHaveCount(0);
		await expect(
			jobHeader(page).getByText('Failed', { exact: true }),
		).toBeVisible({ timeout: LIVE_JOB_TIMEOUT });
		await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
	});

	test('WHEN the live connection drops THEN the badge reads Reconnecting…, and Live again with missed jobs once it is back', async ({
		page,
		account,
		relay,
	}) => {
		const socket = await controlSocket(page);
		await signIn(page, account);
		await page.goto('/jobs');
		await expect(connection(page)).toHaveText('Connection: Live');

		await socket.block();

		await expect(connection(page)).toHaveText('Connection: Reconnecting…');
		await relay.submitJob({
			type: 'MOCK',
			payload: { durationMs: 100, steps: 1 },
		});

		socket.unblock();

		await expect(connection(page)).toHaveText('Connection: Live', {
			timeout: 30_000,
		});
		await expect(jobRows(page, 'Mock job')).toHaveCount(1);
	});
});
