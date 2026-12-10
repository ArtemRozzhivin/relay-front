import { expect, signIn, test } from './support/fixtures';

test.describe('Overview', () => {
	test('WHEN the account has run jobs THEN the overview shows its recent activity and failed count, live, and no pipeline yet', async ({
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

		await expect(
			page.getByRole('heading', { level: 1, name: 'Overview' }),
		).toBeVisible();
		const pipeline = page.getByRole('region', { name: 'Current pipeline' });
		await expect(pipeline).toContainText('No pipeline yet');
		await expect(
			pipeline.getByRole('link', { name: 'Start an import' }),
		).toHaveAttribute('href', '/imports/new');
		const failed = page.getByRole('region', { name: 'Failed jobs' });
		await expect(failed).toMatchAriaSnapshot('- paragraph: 2 failed jobs');
		await expect(
			failed.getByRole('link', { name: 'View failed jobs' }),
		).toHaveAttribute('href', '/failed');
		const activity = page.getByRole('region', { name: 'Recent activity' });
		const rows = activity
			.getByRole('table', { name: 'Jobs' })
			.getByRole('row')
			.filter({ has: page.getByRole('link', { name: 'Mock job' }) });
		await expect(rows).toHaveCount(3);
		await expect(rows.getByText('Done', { exact: true })).toHaveCount(1);
		await expect(rows.getByText('Failed', { exact: true })).toHaveCount(2);

		await relay.failedMockJobs(1);

		await expect(rows).toHaveCount(4);
		await expect(failed).toMatchAriaSnapshot('- paragraph: 3 failed jobs');
	});
});
