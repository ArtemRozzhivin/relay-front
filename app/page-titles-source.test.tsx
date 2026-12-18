import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AppShell } from '@/widgets/app-shell';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

import { adminViewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

const RENAMED = vi.hoisted(() => ' (renamed)');

vi.mock('@/shared/config', async (importOriginal) => {
	const original = await importOriginal<typeof import('@/shared/config')>();
	const rename = (titles: object): object =>
		Object.fromEntries(
			Object.entries(titles).map(([key, title]) => [
				key,
				typeof title === 'string' ? `${title}${RENAMED}` : rename(title),
			]),
		);
	return { ...original, PAGE_TITLES: rename(original.PAGE_TITLES) };
});

vi.mock('next/navigation', () => ({
	usePathname: () => ROUTING_PATH.JOBS,
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

function renderShell() {
	return renderWithProviders(
		<AppShell>
			<main>Jobs page</main>
		</AppShell>,
		{ preloadedState: signedInState(adminViewer()) },
	);
}

describe('page names, renamed in PAGE_TITLES alone', () => {
	it('WHEN the navigation renders THEN every entry reads the new name of the page it links to', () => {
		expect(PAGE_TITLES.HOME).toContain(RENAMED);

		renderShell();

		const entries = within(screen.getByRole('navigation', { name: 'Main' }))
			.getAllByRole('link')
			.map((link) => [link.getAttribute('href'), link.textContent]);
		expect(entries).toStrictEqual([
			[ROUTING_PATH.HOME, PAGE_TITLES.HOME],
			[ROUTING_PATH.JOBS, PAGE_TITLES.JOBS],
			[ROUTING_PATH.IMPORTS.NEW, PAGE_TITLES.IMPORTS.NEW],
			[ROUTING_PATH.IMPORTS.ROOT, PAGE_TITLES.IMPORTS.ROOT],
			[ROUTING_PATH.PIPELINES, PAGE_TITLES.PIPELINES],
			[ROUTING_PATH.FAILED_JOBS, PAGE_TITLES.FAILED_JOBS],
			[ROUTING_PATH.PRODUCTS, PAGE_TITLES.PRODUCTS],
			[ROUTING_PATH.PLAYGROUND, PAGE_TITLES.PLAYGROUND],
			[ROUTING_PATH.SETTINGS.API_KEYS, PAGE_TITLES.SETTINGS.API_KEYS],
			[ROUTING_PATH.SETTINGS.BILLING, PAGE_TITLES.SETTINGS.BILLING],
			[ROUTING_PATH.SETTINGS.ROOT, PAGE_TITLES.SETTINGS.ROOT],
			[ROUTING_PATH.ADMIN.API_KEYS, PAGE_TITLES.ADMIN.API_KEYS],
		]);
	});

	it('WHEN the user menu opens THEN its Account entry reads the new name', async () => {
		const user = userEvent.setup();
		renderShell();

		await user.click(screen.getByRole('button', { name: adminViewer().email }));

		expect(
			await screen.findByRole('menuitem', { name: PAGE_TITLES.SETTINGS.ROOT }),
		).toHaveAttribute('href', ROUTING_PATH.SETTINGS.ROOT);
	});
});
