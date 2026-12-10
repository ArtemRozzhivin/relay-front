import { type Page, request } from '@playwright/test';
import { randomUUID } from 'node:crypto';

import { API_URL } from './support/env';
import { expect, signIn, test } from './support/fixtures';

const keyRow = (page: Page, name: string) =>
	page
		.getByRole('table', { name: 'API keys' })
		.getByRole('row')
		.filter({ has: page.getByRole('cell', { name, exact: true }) });

async function keyClient(key: string) {
	return request.newContext({
		baseURL: API_URL,
		extraHTTPHeaders: { Authorization: `Bearer ${key}` },
	});
}

test.describe('API keys', () => {
	test('WHEN a key is created THEN its secret shows once, Copy key copies it, and closing the dialog hides it for good', async ({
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
		await expect(page.getByRole('button', { name: 'New key' })).toBeDisabled();
		await expect(
			page.getByText('Revoke your current key to create a new one.'),
		).toBeVisible();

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
		const script = await keyClient(key);

		const submitted = await script.post('/jobs', {
			data: { type: 'MOCK', payload: { durationMs: 500, steps: 1 } },
			headers: { 'Idempotency-Key': randomUUID() },
		});
		expect(submitted.status()).toBe(202);

		await signIn(page, account);
		await page.goto('/jobs');
		const jobRow = page
			.getByRole('table', { name: 'Jobs' })
			.getByRole('row')
			.filter({ has: page.getByRole('link', { name: 'Mock job' }) });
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

		const refused = await script.get('/jobs');
		expect(refused.status()).toBe(401);
		await script.dispose();
	});
});
