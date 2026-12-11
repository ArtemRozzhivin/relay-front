import type { Page } from '@playwright/test';

import { expect, signIn, test } from './support/fixtures';
import { newCredentials } from './support/relay-api';

const SIGN_OUT = 'Sign out (all devices)';

const userMenu = (page: Page, email: string) =>
	page.getByRole('banner').getByRole('button', { name: email });

async function signOutFromMenu(page: Page, email: string): Promise<void> {
	await userMenu(page, email).click();
	await page.getByRole('menuitem', { name: SIGN_OUT }).click();
}

async function fillSignIn(
	page: Page,
	email: string,
	password: string,
): Promise<void> {
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Session', () => {
	test('WHEN a visitor creates an account THEN they are signed in and the user menu shows their email and role', async ({
		page,
	}) => {
		const { email, password } = newCredentials();

		await page.goto('/register');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill(password);
		await page.getByRole('button', { name: 'Create account' }).click();

		await expect(
			page.getByRole('heading', { level: 1, name: 'Overview' }),
		).toBeVisible();
		await expect(page).toHaveURL('/');
		await userMenu(page, email).click();
		const menu = page.getByRole('menu');
		await expect(menu).toContainText(email);
		await expect(menu).toContainText('User');
		await expect(page.getByRole('menuitem', { name: SIGN_OUT })).toBeVisible();
	});

	test('WHEN a signed-in page is reloaded THEN the user is still signed in on it', async ({
		page,
		account,
	}) => {
		await signIn(page, account);
		await page.goto('/jobs');
		await expect(
			page.getByRole('heading', { level: 1, name: 'Jobs' }),
		).toBeVisible();

		await page.reload();

		await expect(
			page.getByRole('heading', { level: 1, name: 'Jobs' }),
		).toBeVisible();
		await expect(userMenu(page, account.email)).toBeVisible();
		await expect(page).toHaveURL('/jobs');
	});

	test('WHEN the user signs out THEN the sign-in page opens and the dashboard stays closed', async ({
		page,
		account,
	}) => {
		await signIn(page, account);
		await page.goto('/');
		await expect(
			page.getByRole('heading', { level: 1, name: 'Overview' }),
		).toBeVisible();

		await signOutFromMenu(page, account.email);

		await expect(
			page.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		await expect(page).toHaveURL('/login');

		await page.goto('/jobs');
		await expect(
			page.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		await expect(page).toHaveURL(/\/login\?next=%2Fjobs$/);
	});

	test('WHEN the password is wrong THEN "Email or password is incorrect." shows and nobody is signed in', async ({
		page,
		account,
	}) => {
		await page.goto('/login');

		await fillSignIn(page, account.email, `${account.password}-wrong`);

		await expect(page.getByRole('main').getByRole('alert')).toHaveText(
			'Email or password is incorrect.',
		);
		await expect(page).toHaveURL('/login');
		await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
	});

	test('WHEN the sign-in form holds an invalid email and a short password THEN each field says why and nothing is sent', async ({
		page,
	}) => {
		let sent = false;
		page.on('request', (sentRequest) => {
			if (sentRequest.url().includes('/api/session/login')) sent = true;
		});
		await page.goto('/login');

		await fillSignIn(page, 'not-an-email', 'short');

		await expect(page.getByLabel('Email')).toHaveAccessibleDescription(
			'Enter a valid email address.',
		);
		await expect(page.getByLabel('Password')).toHaveAccessibleDescription(
			'Passwords have at least 8 characters.',
		);
		expect(sent).toBe(false);
	});

	test('WHEN a signed-out visitor opens a dashboard address THEN sign-in opens, and signing in returns to that address', async ({
		page,
		account,
	}) => {
		await page.goto('/jobs?status=SUCCEEDED');

		await expect(
			page.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		await expect(page).toHaveURL(/\/login\?next=/);

		await fillSignIn(page, account.email, account.password);

		await expect(
			page.getByRole('heading', { level: 1, name: 'Jobs' }),
		).toBeVisible();
		await expect(page).toHaveURL('/jobs?status=SUCCEEDED');
		await expect(page.getByRole('combobox', { name: 'Status' })).toHaveText(
			'Done',
		);
	});

	test('WHEN the user signs out in one tab THEN the other tab lands on sign-in with no message', async ({
		page,
		context,
		account,
	}) => {
		await signIn(page, account);
		await page.goto('/jobs');
		await expect(userMenu(page, account.email)).toBeVisible();
		const otherTab = await context.newPage();
		await otherTab.goto('/products');
		await expect(
			otherTab.getByRole('heading', { level: 1, name: 'Products' }),
		).toBeVisible();

		await signOutFromMenu(page, account.email);

		await expect(
			otherTab.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		await expect(otherTab).toHaveURL(/\/login/);
		await expect(
			otherTab.getByText('Your session has ended. Please sign in again.'),
		).toHaveCount(0);
		await expect(page).toHaveURL('/login');
	});

	test('WHEN the cookie is gone while a tab is still signed in from memory and a job row is clicked THEN the job page or sign-in opens, never a lasting loader', async ({
		page,
		context,
		account,
		relay,
	}) => {
		await relay.submitJob({
			type: 'MOCK',
			payload: { durationMs: 1000, steps: 1 },
		});
		await signIn(page, account);
		await page.goto('/jobs');
		const jobLink = page
			.getByRole('table', { name: 'Jobs' })
			.getByRole('link', { name: 'Mock job' });
		await expect(jobLink).toBeVisible();
		const otherTab = await context.newPage();
		await otherTab.goto('/products');
		await expect(
			otherTab.getByRole('heading', { level: 1, name: 'Products' }),
		).toBeVisible();

		await context.clearCookies();
		await otherTab.reload();
		await expect(
			otherTab.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		await expect(otherTab).toHaveURL(/\/login\?next=%2Fproducts$/);

		await jobLink.click();

		await expect(
			page
				.getByRole('heading', { level: 1, name: 'Mock job' })
				.or(page.getByRole('heading', { level: 1, name: 'Sign in' })),
		).toBeVisible();
	});

	test('WHEN "Sign out (all devices)" is chosen THEN another device can no longer renew its session', async ({
		page,
		browser,
		account,
	}) => {
		const otherDevice = await browser.newContext();
		const otherPage = await otherDevice.newPage();
		await signIn(otherPage, account);
		await otherPage.goto('/jobs');
		await expect(userMenu(otherPage, account.email)).toBeVisible();
		await signIn(page, account);
		await page.goto('/settings');
		await expect(
			page.getByRole('heading', { level: 1, name: 'Account' }),
		).toBeVisible();
		await expect(
			page.getByText(
				'Ends your session here and on every other device. Other devices are signed out within 15 minutes.',
			),
		).toBeVisible();

		await page.getByRole('button', { name: SIGN_OUT }).click();
		await expect(page).toHaveURL('/login');

		await otherPage.reload();
		await expect(
			otherPage.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		await expect(otherPage).toHaveURL(/\/login\?next=%2Fjobs$/);
		await otherDevice.close();
	});

	test('WHEN Relay can\'t be reached at start-up THEN "Can\'t reach Relay" shows with Retry, which recovers once it answers', async ({
		page,
		account,
	}) => {
		await signIn(page, account);
		// Relay down is the session route's 503; the browser never reaches the route, so the cookie stays unspent.
		await page.route('**/api/session/refresh', (route) =>
			route.fulfill({
				status: 503,
				json: {
					success: false,
					error: {
						code: 'SERVICE_UNAVAILABLE',
						message: 'Relay is unavailable',
					},
					requestId: 'e2e-forced-503',
				},
			}),
		);

		await page.goto('/jobs');

		await expect(page.getByRole('main').getByRole('alert')).toContainText(
			"Can't reach Relay. Check your connection.",
		);
		await expect(
			page.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toHaveCount(0);

		await page.unroute('**/api/session/refresh');
		await page.getByRole('button', { name: 'Retry' }).click();

		await expect(
			page.getByRole('heading', { level: 1, name: 'Jobs' }),
		).toBeVisible();
		await expect(userMenu(page, account.email)).toBeVisible();
	});
});
