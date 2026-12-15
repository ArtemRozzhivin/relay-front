import { expectNoAxeViolations, THEMES } from './support/axe';
import { expect, signIn, test } from './support/fixtures';
import { mainNav, pageHeading } from './support/locators';

// The e2e stack's API has no Stripe keys, so billing is off and a new account is on Free.
const BILLING_OFF = 'Billing is off on this server.';
const METERS = [
	['AI products this month', '0 of 100'],
	['Products in the store', '0 of 500'],
	['Active API keys', '0 of 1'],
] as const;

test.describe('Billing', () => {
	test('WHEN billing is off on the server THEN the page shows the plan and the three meters, no button, and never calls checkout or the portal', async ({
		page,
		account,
	}) => {
		const stripeLinkRequests: string[] = [];
		page.on('request', (request) => {
			const { pathname } = new URL(request.url());
			if (/\/billing\/(checkout|portal)$/.test(pathname)) {
				stripeLinkRequests.push(pathname);
			}
		});
		await signIn(page, account);
		await page.goto('/');

		await mainNav(page).getByRole('link', { name: 'Billing' }).click();

		await expect(page).toHaveURL('/settings/billing');
		await expect(pageHeading(page, 'Billing')).toBeVisible();
		const card = page.getByRole('region', { name: 'Free plan' });
		await expect(card.getByText(BILLING_OFF)).toBeVisible();
		for (const [meter, amount] of METERS) {
			const bar = page.getByRole('progressbar', { name: meter });
			await expect(bar).toBeVisible();
			await expect(bar).toHaveAttribute('aria-valuetext', amount);
		}
		await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
		expect(stripeLinkRequests).toStrictEqual([]);
	});

	test('WHEN Stripe sends the browser back with ?checkout=cancelled THEN "No charge was made." shows once, and the query is replaced away with the rest kept', async ({
		page,
		account,
	}) => {
		await signIn(page, account);
		await page.goto('/');
		await expect(mainNav(page)).toBeVisible();

		await page.goto('/settings/billing?checkout=cancelled&from=e2e');

		await expect(page.getByText('No charge was made.')).toBeVisible();
		await expect(page).toHaveURL('/settings/billing?from=e2e');
		await expect(page.getByText('No charge was made.')).toHaveCount(1);

		await page.goBack();
		await expect(page).toHaveURL('/');
	});

	for (const theme of THEMES) {
		test.describe(`${theme} theme`, () => {
			test.use({ colorScheme: theme });

			test(`WHEN the billing page is shown in the ${theme} theme THEN axe finds no WCAG 2.2 AA violation`, async ({
				page,
				account,
			}, testInfo) => {
				await signIn(page, account);
				await page.goto('/settings/billing');
				await expect(pageHeading(page, 'Billing')).toBeVisible();
				await expect(page.getByText(BILLING_OFF)).toBeVisible();

				await expectNoAxeViolations(page, testInfo, 'Billing', theme);
			});
		});
	}
});
