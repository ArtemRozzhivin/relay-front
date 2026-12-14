import type { Locator, Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

import { API_URL, TEST_JOB_TYPES } from './support/env';
import { expect, signIn, test } from './support/fixtures';
import { pageHeading } from './support/locators';

const REPLAYED = 'Relay already had this request; here is the same job.';

const card = (page: Page, title: 'Mock job' | 'Charge') =>
	page.getByRole('region', { name: title });

// The card's status region repeats the result's text off screen; this finds the text shown.
const shown = (scope: Locator, text: string) =>
	scope.getByText(text).and(scope.locator(':not([role="status"])'));

async function openPlayground(page: Page): Promise<void> {
	await page.goto('/playground');
	await expect(pageHeading(page, 'Playground')).toBeVisible();
}

test.describe('Playground', () => {
	test.skip(
		!TEST_JOB_TYPES,
		'NEXT_PUBLIC_TEST_JOB_TYPES is off, so the dashboard has no Playground: set it to true in .env.local and restart the dashboard.',
	);

	test('WHEN a mock job that fails on purpose is submitted THEN its result follows it through a retry to Failed', async ({
		page,
		account,
	}) => {
		await signIn(page, account);
		await openPlayground(page);
		const mock = card(page, 'Mock job');

		// Failure rate 1, not 0.5: every attempt fails, so the retry shows on every run.
		await mock.getByLabel('Duration (ms)').fill('6000');
		await mock.getByLabel('Steps').fill('2');
		await mock.getByLabel('Failure rate').fill('1');
		await mock.getByLabel('Max attempts').fill('2');
		await mock.getByRole('button', { name: 'Submit mock job' }).click();

		await expect(shown(mock, 'Job submitted.')).toBeVisible();
		await expect(mock.getByText('Attempt 2 of 2')).toBeVisible({
			timeout: 45_000,
		});
		await expect(mock.getByText('Failed', { exact: true })).toBeVisible({
			timeout: 30_000,
		});
	});

	test('WHEN "Send the same request again" is pressed THEN Relay answers with the same job instead of starting another', async ({
		page,
		account,
		relay,
	}) => {
		await signIn(page, account);
		await openPlayground(page);
		const mock = card(page, 'Mock job');
		await mock.getByLabel('Duration (ms)').fill('500');
		await mock.getByRole('button', { name: 'Submit mock job' }).click();
		await expect(shown(mock, 'Job submitted.')).toBeVisible();
		const jobLink = mock.getByRole('link', { name: 'Open the job' });
		const href = await jobLink.getAttribute('href');

		await mock
			.getByRole('button', { name: 'Send the same request again' })
			.click();

		await expect(shown(mock, REPLAYED)).toBeVisible();
		await expect(jobLink).toHaveAttribute('href', href ?? '');
		expect((await relay.listJobs({ type: 'MOCK' })).items).toHaveLength(1);
	});

	test('WHEN a charge is submitted twice because the first answer was lost THEN Relay charges once and answers the second with the same job', async ({
		page,
		account,
		relay,
	}) => {
		await signIn(page, account);
		await openPlayground(page);
		const charge = card(page, 'Charge');
		// Relay gets the first submit but its answer never reaches the page: a lost answer can't be made on demand.
		await page.route(
			`${API_URL}/jobs`,
			async (route) => {
				if (route.request().method() !== 'POST') return route.fallback();
				await route.fetch();
				await route.abort();
			},
			{ times: 1 },
		);

		await charge.getByLabel('Reference').fill(`order-${randomUUID()}`);
		await charge.getByRole('button', { name: 'Submit charge' }).click();

		await expect(charge.getByRole('alert')).toContainText(
			"Can't reach Relay. Check your connection.",
		);
		await expect(charge.getByRole('alert')).toContainText(
			"Relay may have received it anyway. Submit the same values again: if it did, you'll get that job back, not a second one.",
		);

		await charge.getByRole('button', { name: 'Submit charge' }).click();

		await expect(shown(charge, REPLAYED)).toBeVisible();
		await expect(charge.getByText('Done', { exact: true })).toBeVisible({
			timeout: 45_000,
		});
		const charges = (await relay.listJobs({ type: 'CHARGE' })).items;
		expect(charges).toHaveLength(1);
		await expect(
			charge.getByRole('link', { name: 'Open the job' }),
		).toHaveAttribute('href', `/jobs/${charges[0].id}`);
	});
});
