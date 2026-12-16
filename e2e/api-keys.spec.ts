import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

import { expect, signIn, test } from './support/fixtures';
import { jobRows } from './support/locators';
import { RelayClient } from './support/relay-api';

const keyRow = (page: Page, name: string) =>
	page
		.getByRole('table', { name: 'API keys' })
		.getByRole('row')
		.filter({ has: page.getByRole('cell', { name, exact: true }) });

test.describe('API keys', () => {
	test('WHEN a key is created THEN its secret shows once, Copy key copies it, closing the dialog hides it for good, and "New key" says the Free plan\'s one key is in use', async ({
		page,
		context,
		browserName,
		account,
	}) => {
		const name = `e2e key ${randomUUID().slice(0, 8)}`;
		await signIn(page, account);
		await page.goto('/settings/api-keys');
		await expect(page.getByText('No API keys yet')).toBeVisible();

		await page.getByRole('button', { name: 'New key' }).click();
		const form = page.getByRole('dialog', { name: 'New API key' });
		await form.getByLabel('Name').fill(name);
		await form.getByRole('checkbox', { name: 'Read' }).check();
		await form.getByRole('checkbox', { name: 'Write' }).check();
		await form.getByRole('button', { name: 'Create key' }).click();

		const shown = page.getByRole('dialog', { name: 'Your new API key' });
		await expect(shown).toContainText(
			"Copy it now. You won't see this key again.",
		);
		const secret = (await shown.getByText(/^relay_/).textContent()) ?? '';
		expect(secret).toMatch(/^relay_.{43}$/);

		if (browserName === 'chromium') {
			await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		}
		await shown.getByRole('button', { name: 'Copy key' }).click();
		await expect(shown.getByText('Copied')).toBeVisible();
		// WebKit refuses a page's clipboard read outside a real paste, so it checks the "Copied" feedback only.
		if (browserName !== 'webkit') {
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
				secret,
			);
		}

		await shown.getByRole('button', { name: 'Done' }).click();

		await expect(shown).toBeHidden();
		const row = keyRow(page, name);
		await expect(row).toContainText('Active');
		await expect(row).toContainText(`${secret.slice(0, 12)}…`);
		await expect(page.getByText(secret)).toHaveCount(0);
		const newKey = page.getByRole('button', { name: 'New key' });
		await expect(newKey).toBeDisabled();
		// The stack runs on Free with billing off: no Stripe keys, so no upgrade is offered.
		await expect(newKey).toHaveAccessibleDescription(
			'Your Free plan allows 1 API key. Revoke one to make another.',
		);

		await page.reload();
		await expect(keyRow(page, name)).toContainText('Active');
		await expect(page.getByText(secret)).toHaveCount(0);
	});

	test('WHEN a script calls Relay with the key THEN its job shows in the dashboard, and once the key is revoked Relay refuses it', async ({
		page,
		account,
		relay,
	}) => {
		const name = `script key ${randomUUID().slice(0, 8)}`;
		const { key } = await relay.createApiKey(name);
		const script = await RelayClient.withToken(key);

		await script.submitJob({
			type: 'MOCK',
			payload: { durationMs: 500, steps: 1 },
		});

		await signIn(page, account);
		await page.goto('/jobs');
		const jobRow = jobRows(page, 'Mock job');
		await expect(jobRow).toHaveCount(1);
		await expect(jobRow.getByText('Done', { exact: true })).toBeVisible({
			timeout: 45_000,
		});

		await page.goto('/settings/api-keys');
		await expect(keyRow(page, name)).not.toContainText('Never');
		await page.getByRole('button', { name: `Revoke ${name}` }).click();
		const confirm = page.getByRole('dialog', { name: 'Revoke this API key?' });
		await expect(confirm).toContainText(
			`Anything using ${name} (${key.slice(0, 12)}…) stops working on its very next request. You can't undo this.`,
		);
		await confirm.getByRole('button', { name: 'Revoke key' }).click();

		await expect(page.getByText('API key revoked.')).toBeVisible();
		await expect(keyRow(page, name)).toContainText('Revoked');
		await expect(page.getByRole('button', { name: 'New key' })).toBeEnabled();

		const refused = await script.raw.get('/jobs');
		expect(refused.status()).toBe(401);
		await script.dispose();
	});
});
