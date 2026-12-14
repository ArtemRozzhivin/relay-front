import type { Locator, Page } from '@playwright/test';

export const pageHeading = (page: Page, name: string): Locator =>
	page.getByRole('heading', { level: 1, name });

export const mainNav = (page: Page): Locator =>
	page.getByRole('navigation', { name: 'Main' });

// `has` is matched inside each row, so the link locator comes from the page, not from `within`.
export const jobRows = (
	page: Page,
	typeLabel: string,
	{
		table = 'Jobs',
		within = page,
	}: { table?: string; within?: Page | Locator } = {},
): Locator =>
	within
		.getByRole('table', { name: table })
		.getByRole('row')
		.filter({ has: page.getByRole('link', { name: typeLabel }) });
