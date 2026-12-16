import { expectNoAxeViolations, THEMES } from './support/axe';
import { expect, signIn, test } from './support/fixtures';
import { mainNav, pageHeading } from './support/locators';

test.describe('Page not found', () => {
	test('WHEN a signed-in user opens an address the dashboard lacks THEN it answers 404 with the not-found page inside the shell, and its link leads to Overview', async ({
		page,
		account,
		browserName,
	}, testInfo) => {
		await signIn(page, account);

		const response = await page.goto('/no-such-page');

		expect(response?.status()).toBe(404);
		await expect(pageHeading(page, 'Page not found')).toBeVisible();
		await expect(
			page.getByText(
				"The page you're looking for doesn't exist, or it was moved.",
			),
		).toBeVisible();
		await expect(mainNav(page)).toBeVisible();
		await expect(page).toHaveTitle('Page not found · Relay');
		if (browserName === 'chromium') {
			for (const theme of THEMES) {
				await page.emulateMedia({ colorScheme: theme });
				await expectNoAxeViolations(page, testInfo, 'Page not found', theme);
			}
		}

		const back = page
			.getByRole('main')
			.getByRole('link', { name: 'Back to Overview' });
		await expect(back).toHaveAttribute('href', '/');
		await back.click();

		await expect(pageHeading(page, 'Overview')).toBeVisible();
		expect(new URL(page.url()).pathname).toBe('/');
	});
});
