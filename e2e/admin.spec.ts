import { request } from '@playwright/test';
import { randomUUID } from 'node:crypto';

import { ADMIN_EMAIL, ADMIN_PASSWORD, API_URL, HAS_ADMIN } from './support/env';
import { expect, signIn, test } from './support/fixtures';

const ADMIN_ENTRY = 'Admin · API keys';

test.describe('Admin keys', () => {
	test('WHEN a USER is signed in THEN the navigation has no admin entry and the admin page refuses them', async ({
		page,
		account,
	}) => {
		await signIn(page, account);
		await page.goto('/');
		const nav = page.getByRole('navigation', { name: 'Main' });
		await expect(nav.getByRole('link', { name: 'Overview' })).toBeVisible();
		await expect(nav.getByRole('link', { name: ADMIN_ENTRY })).toHaveCount(0);

		await page.goto('/admin/api-keys');

		await expect(
			page.getByText("You don't have access to this page."),
		).toBeVisible();
		await expect(
			page.getByRole('table', { name: 'API keys of every account' }),
		).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^Revoke/ })).toHaveCount(0);
	});

	test.describe('as an ADMIN', () => {
		test.skip(
			!HAS_ADMIN,
			'Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD: the API has no route to make an admin.',
		);

		test("WHEN an admin filters by an owner's email and revokes their keys THEN the key shows Revoked and Relay refuses it", async ({
			page,
			account,
			relay,
		}) => {
			const name = `admin target ${randomUUID().slice(0, 8)}`;
			const { key } = await relay.createApiKey(name);
			await signIn(page, { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
			await page.goto('/');
			const nav = page.getByRole('navigation', { name: 'Main' });

			await nav.getByRole('link', { name: ADMIN_ENTRY }).click();

			await expect(
				page.getByRole('heading', { level: 1, name: ADMIN_ENTRY }),
			).toBeVisible();
			await page.getByLabel('Owner email').fill(account.email);
			await page.getByRole('button', { name: 'Filter', exact: true }).click();
			const table = page.getByRole('table', {
				name: 'API keys of every account',
			});
			const row = table.getByRole('row').filter({ hasText: name });
			await expect(row).toContainText(account.email);
			await expect(row).toContainText('Active');

			await page
				.getByRole('button', { name: `Revoke the keys of ${account.email}…` })
				.click();
			const confirm = page.getByRole('dialog', { name: 'Revoke 1 key?' });
			await expect(confirm).toContainText(
				`Every active key of ${account.email} stops working on its next request. You can't undo this.`,
			);
			await confirm.getByRole('button', { name: 'Revoke 1 key' }).click();

			await expect(
				page.getByText(`Revoked 1 key of ${account.email}.`),
			).toBeVisible();
			await expect(row).toContainText('Revoked');
			const script = await request.newContext({
				baseURL: API_URL,
				extraHTTPHeaders: { Authorization: `Bearer ${key}` },
			});
			expect((await script.get('/jobs')).status()).toBe(401);
			await script.dispose();
		});
	});
});
