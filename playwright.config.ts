import { defineConfig, devices } from '@playwright/test';

import { BASE_URL } from './e2e/support/env';

const CI = Boolean(process.env.CI);

const A11Y_SPEC = /a11y\.spec\.ts$/;

export default defineConfig({
	testDir: './e2e',
	fullyParallel: true,
	forbidOnly: CI,
	retries: CI ? 1 : 0,
	// Every test drives the one local API and its worker (5 jobs at once by default): more workers only queue.
	workers: CI ? 2 : 4,
	timeout: 120_000,
	expect: { timeout: 15_000 },
	reporter: [['list'], ['html', { open: 'never' }]],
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
			use: { ...devices['Desktop Safari'] },
			testIgnore: A11Y_SPEC,
		},
	],
	webServer: {
		command: 'npm run start',
		url: BASE_URL,
		reuseExistingServer: !CI,
		timeout: 120_000,
	},
});
