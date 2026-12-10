import { expect, type Page, test as base } from '@playwright/test';

import { BASE_URL } from './env';
import { type Credentials, registerAccount, RelayClient } from './relay-api';

type Fixtures = {
	account: Credentials;
	relay: RelayClient;
};

export const test = base.extend<Fixtures>({
	account: async ({}, provide) => {
		await provide(await registerAccount());
	},
	relay: async ({ account }, provide) => {
		const relay = await RelayClient.signIn(account);
		await provide(relay);
		await relay.dispose();
	},
});

export { expect };

export async function signIn(
	page: Page,
	{ email, password }: Credentials,
): Promise<void> {
	const origin = test.info().project.use.baseURL ?? BASE_URL;
	const response = await page.request.post('/api/session/login', {
		data: { email, password },
		// Sent from Node, which adds no Origin, and the session route refuses a request without the app's own.
		headers: { Origin: origin },
		failOnStatusCode: false,
	});
	expect(response.status(), await response.text()).toBe(200);
}
