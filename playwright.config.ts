import { defineConfig, devices } from '@playwright/test';

import { BASE_URL, CI, WEBKIT_BASE_URL } from './e2e/support/env';

const A11Y_SPEC = /a11y\.spec\.ts$/;

const SERVER_TIMEOUT_MS = 120_000;

// A production build's refresh cookie is Secure, which WebKit drops on http://localhost; a dev server's isn't.
const webkitDevServer =
	WEBKIT_BASE_URL === BASE_URL
		? []
		: [
				{
					command: `npx next dev -p ${new URL(WEBKIT_BASE_URL).port}`,
					url: WEBKIT_BASE_URL,
					reuseExistingServer: !CI,
					timeout: SERVER_TIMEOUT_MS,
				},
			];

export default defineConfig({
	testDir: './e2e',
	fullyParallel: true,
	forbidOnly: CI,
	retries: CI ? 1 : 0,
	// Every test drives the one local API and its worker (5 jobs at once by default): more workers only queue.
	workers: CI ? 2 : 4,
	timeout: 120_000,
	expect: { timeout: 15_000 },
	reporter: [
		...(CI ? [['github'] as const] : []),
		['list'],
		['html', { open: 'never' }],
	],
	use: {
		baseURL: BASE_URL,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
	},
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] } },
		{
			name: 'firefox',
			use: { ...devices['Desktop Firefox'] },
			testIgnore: A11Y_SPEC,
		},
		{
			name: 'webkit',
			use: { ...devices['Desktop Safari'], baseURL: WEBKIT_BASE_URL },
			testIgnore: A11Y_SPEC,
		},
	],
	webServer: [
		{
			// Locally a dev server, never a production build left in .next by an older `npm run build`.
			command: CI ? 'npm run start' : 'npm run dev',
			url: BASE_URL,
			reuseExistingServer: !CI,
			timeout: SERVER_TIMEOUT_MS,
		},
		...webkitDevServer,
	],
});
