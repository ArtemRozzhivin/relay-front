import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

import { expectNoAxeViolations, THEMES } from './support/axe';
import { TEST_JOB_TYPES } from './support/env';
import { expect, signIn, test } from './support/fixtures';
import { mainNav, pageHeading } from './support/locators';
import type { RelayClient } from './support/relay-api';

type SignedOutPage = {
	name: string;
	path: string;
	ready: (page: Page) => Promise<void>;
};

type SignedInPage = {
	name: string;
	path: (relay: RelayClient) => Promise<string>;
	ready: (page: Page) => Promise<void>;
};

const heading = (page: Page, name: string) =>
	expect(pageHeading(page, name)).toBeVisible();

const tableRows = (page: Page, name: string) =>
	page.getByRole('table', { name }).getByRole('row');

async function jobsOfEveryOutcome(relay: RelayClient) {
	const done = await relay.submitJob({
		type: 'MOCK',
		payload: { durationMs: 100, steps: 2 },
	});
	const [failed] = await relay.failedMockJobs(1);
	await relay.waitForJob(done.id, ['SUCCEEDED']);
	return { done, failed };
}

// The title is in the served HTML; the form follows once the start-up refresh answers.
const signedOutForm = async (page: Page, title: string) => {
	await heading(page, title);
	await expect(page.getByLabel('Email')).toBeVisible();
};

const SIGNED_OUT_PAGES: readonly SignedOutPage[] = [
	{
		name: 'Sign in',
		path: '/login',
		ready: (page) => signedOutForm(page, 'Sign in'),
	},
	{
		name: 'Create an account',
		path: '/register',
		ready: (page) => signedOutForm(page, 'Create an account'),
	},
];

const PLAYGROUND: SignedInPage = {
	name: 'Playground',
	path: async () => '/playground',
	ready: async (page) => {
		await heading(page, 'Playground');
		await expect(
			page.getByRole('button', { name: 'Submit mock job' }),
		).toBeVisible();
	},
};

const PLAYGROUND_SWITCHED_OFF: SignedInPage = {
	name: 'Playground (switched off)',
	path: async () => '/playground',
	ready: async (page) => {
		await heading(page, 'Page not found');
		await expect(mainNav(page)).toHaveCount(1);
	},
};

const SIGNED_IN_PAGES: readonly SignedInPage[] = [
	{
		name: 'Overview',
		path: async (relay) => {
			await jobsOfEveryOutcome(relay);
			return '/';
		},
		ready: async (page) => {
			await heading(page, 'Overview');
			await expect(page.getByText('No pipeline yet')).toBeVisible();
			await expect(
				page.getByRole('link', {
					name: /^Failed jobs\s*1\s*It won’t run again until you retry it\.$/,
				}),
			).toBeVisible();
			await expect(tableRows(page, 'Jobs')).toHaveCount(3);
		},
	},
	{
		name: 'Jobs',
		path: async (relay) => {
			await jobsOfEveryOutcome(relay);
			return '/jobs';
		},
		ready: async (page) => {
			await heading(page, 'Jobs');
			await expect(tableRows(page, 'Jobs')).toHaveCount(3);
		},
	},
	{
		name: 'Job details',
		path: async (relay) => {
			const { failed } = await jobsOfEveryOutcome(relay);
			return `/jobs/${failed.id}`;
		},
		ready: async (page) => {
			await heading(page, 'Mock job');
			await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
		},
	},
	{
		name: 'Pipeline (not found)',
		path: async () => `/pipelines/${randomUUID()}`,
		ready: (page) => expect(page.getByText('Pipeline not found')).toBeVisible(),
	},
	{
		name: 'New import',
		path: async () => '/imports/new',
		ready: async (page) => {
			await heading(page, 'New import');
			await expect(
				page.getByRole('button', { name: 'Import and enrich' }),
			).toBeVisible();
		},
	},
	{
		name: 'Imports',
		path: async () => '/imports',
		ready: async (page) => {
			await heading(page, 'Imports');
			await expect(page.getByText('No imports yet')).toBeVisible();
		},
	},
	{
		name: 'Pipelines',
		path: async () => '/pipelines',
		ready: async (page) => {
			await heading(page, 'Pipelines');
			await expect(page.getByText('No pipelines yet')).toBeVisible();
		},
	},
	{
		name: 'Failed jobs',
		path: async (relay) => {
			await jobsOfEveryOutcome(relay);
			return '/failed?errorCode=ATTEMPTS_EXHAUSTED';
		},
		ready: async (page) => {
			await heading(page, 'Failed jobs');
			await expect(tableRows(page, 'Failed jobs')).toHaveCount(2);
			await expect(
				page.getByRole('tab', { name: 'Gave up after retries 1' }),
			).toBeVisible();
		},
	},
	{
		name: 'Products',
		path: async () => '/products',
		ready: async (page) => {
			await heading(page, 'Products');
			await expect(page.getByText('No products yet')).toBeVisible();
		},
	},
	{
		name: 'API keys',
		path: async (relay) => {
			await relay.createApiKey('a11y key');
			return '/settings/api-keys';
		},
		ready: async (page) => {
			await heading(page, 'API keys');
			await expect(
				page.getByRole('cell', { name: 'a11y key', exact: true }),
			).toBeVisible();
		},
	},
	{
		name: 'Account',
		path: async () => '/settings',
		ready: async (page) => {
			await heading(page, 'Account');
			await expect(
				page.getByRole('button', { name: 'Sign out (all devices)' }),
			).toBeVisible();
		},
	},
	{
		name: 'Admin keys (as a user)',
		path: async () => '/admin/api-keys',
		ready: (page) =>
			expect(
				page.getByText("You don't have access to this page."),
			).toBeVisible(),
	},
];

for (const theme of THEMES) {
	test.describe(`${theme} theme`, () => {
		test.use({ colorScheme: theme });

		for (const audited of SIGNED_OUT_PAGES) {
			test(`WHEN ${audited.name} is shown in the ${theme} theme THEN axe finds no WCAG 2.2 AA violation`, async ({
				page,
			}, testInfo) => {
				await page.goto(audited.path);
				await audited.ready(page);

				await expectNoAxeViolations(page, testInfo, audited.name, theme);
			});
		}

		for (const audited of [
			...SIGNED_IN_PAGES,
			TEST_JOB_TYPES ? PLAYGROUND : PLAYGROUND_SWITCHED_OFF,
		]) {
			test(`WHEN ${audited.name} is shown in the ${theme} theme THEN axe finds no WCAG 2.2 AA violation`, async ({
				page,
				account,
				relay,
			}, testInfo) => {
				await signIn(page, account);
				await page.goto(await audited.path(relay));
				await audited.ready(page);

				await expectNoAxeViolations(page, testInfo, audited.name, theme);
			});
		}
	});
}
