import { expect, signIn, test } from './support/fixtures';
import { jobRows, pageHeading } from './support/locators';

test.describe('Overview', () => {
	test('WHEN the account has run jobs THEN the overview shows its figures, what the failed jobs wait for, its recent activity, live, and no pipeline yet', async ({
		page,
		account,
		relay,
	}) => {
		const done = await relay.submitJob({
			type: 'MOCK',
			payload: { durationMs: 100, steps: 1 },
		});
		await relay.failedMockJobs(2);
		await relay.waitForJob(done.id, ['SUCCEEDED']);
		await signIn(page, account);

		await page.goto('/');

		await expect(pageHeading(page, 'Overview')).toBeVisible();
		const pipeline = page.getByRole('region', { name: 'Latest pipeline' });
		await expect(pipeline).toContainText('No pipeline yet');
		await expect(
			pipeline.getByRole('link', { name: 'Start an import' }),
		).toHaveAttribute('href', '/imports/new');
		const figures = page.getByRole('region', { name: 'At a glance' });
		const failed = figures.getByRole('link', { name: /^Failed jobs/ });
		await expect(failed).toHaveAccessibleName(
			/^Failed jobs\s*2\s*They won’t run again until you retry them\.$/,
		);
		await expect(failed).toHaveAttribute('href', '/failed');
		const activity = page.getByRole('region', { name: 'Recent activity' });
		const rows = jobRows(page, 'Mock job', { within: activity });
		await expect(rows).toHaveCount(3);
		await expect(rows.getByText('Done', { exact: true })).toHaveCount(1);
		await expect(rows.getByText('Failed', { exact: true })).toHaveCount(2);
		const products = figures.getByRole('link', {
			name: /^Products in the store/,
		});
		await expect(products).toContainText('Free plan');
		await expect(products).toHaveAttribute('href', '/products');
		await expect(
			figures.getByRole('link', { name: /^AI products this month/ }),
		).toHaveAttribute('href', '/settings/billing');

		await relay.failedMockJobs(1);

		await expect(rows).toHaveCount(4);
		await expect(failed).toHaveAccessibleName(
			/^Failed jobs\s*3\s*They won’t run again until you retry them\.$/,
		);
	});
});
