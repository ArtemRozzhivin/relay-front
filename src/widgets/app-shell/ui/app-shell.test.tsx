import type { ComponentType } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	INCOMPLETE_SIGN_OUT_MESSAGE,
	IncompleteSignOutNotice,
} from '@/features/sign-out';
import {
	INCOMPLETE_SIGN_OUT_KEY,
	recordSignOutOutcome,
} from '@/features/sign-out/model/incomplete-sign-out';

import { ROUTING_PATH } from '@/shared/config';

import { viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { AppShell, type AppShellProps } from './app-shell';

vi.mock('next/navigation', () => ({
	usePathname: () => ROUTING_PATH.JOBS,
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const COOKIE_KEPT = { cookieCleared: false, revoked: false };

function renderShell(Shell: ComponentType<AppShellProps> = AppShell) {
	return renderWithProviders(
		<Shell>
			<main>Jobs page</main>
		</Shell>,
		{ preloadedState: signedInState() },
	);
}

afterEach(() => {
	// A test that reloads leaves this page's copy of the warning behind.
	recordSignOutOutcome({ cookieCleared: true, revoked: true });
	window.sessionStorage.clear();
});

describe('AppShell', () => {
	it('WHEN a viewer is signed in THEN the page sits beside the navigation, under a header with the connection status and the user menu', () => {
		const me = viewer({ email: 'seller@example.com' });

		renderWithProviders(
			<AppShell>
				<main>Jobs page</main>
			</AppShell>,
			{ preloadedState: signedInState(me) },
		);

		expect(screen.getByRole('main')).toHaveTextContent('Jobs page');
		expect(screen.getByRole('link', { name: 'Relay' })).toHaveAttribute(
			'href',
			ROUTING_PATH.HOME,
		);
		expect(
			screen.getByRole('navigation', { name: 'Main' }),
		).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'Jobs' })).toHaveAttribute(
			'aria-current',
			'page',
		);
		expect(screen.getByRole('banner')).toContainElement(
			screen.getByRole('status'),
		);
		expect(screen.getByRole('banner')).toContainElement(
			screen.getByRole('button', { name: 'seller@example.com' }),
		);
	});

	it("WHEN the tab reloaded after a sign-out that couldn't clear the cookie, and the start-up refresh signed it back in THEN the warning shows above the page, once", async () => {
		recordSignOutOutcome(COOKIE_KEPT);

		vi.resetModules();
		const { AppShell: ReloadedAppShell } = await import('./app-shell');
		const first = renderShell(ReloadedAppShell);

		const alert = screen.getByRole('alert');
		expect(alert).toHaveTextContent(INCOMPLETE_SIGN_OUT_MESSAGE);
		expect(
			alert.compareDocumentPosition(screen.getByRole('main')) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		expect(window.sessionStorage.getItem(INCOMPLETE_SIGN_OUT_KEY)).toBeNull();
		first.unmount();

		renderShell(ReloadedAppShell);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN another notice (the /login page) already showed the warning THEN the shell shows nothing', () => {
		recordSignOutOutcome(COOKIE_KEPT);
		render(<IncompleteSignOutNotice />).unmount();

		renderShell();

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN no sign-out left a warning THEN the shell shows none', () => {
		renderShell();

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN the header holds more than one row fits THEN it wraps and grows, and never pushes its first item past the left edge', () => {
		renderShell();

		const header = screen.getByRole('banner');
		expect(header).toHaveClass('flex-wrap', 'min-h-14', 'justify-end-safe');
		expect(header).not.toHaveClass('h-14', 'justify-end');
	});

	it('WHEN the sidebar is taller than a short screen THEN its links scroll inside it, under a logo row that stays put', () => {
		renderShell();

		const nav = screen.getByRole('navigation', { name: 'Main' });
		const sidebar = nav.parentElement;
		expect(sidebar).toHaveClass(
			'md:sticky',
			'md:h-screen',
			'md:flex',
			'md:flex-col',
		);
		expect(nav).toHaveClass(
			'md:min-h-0',
			'md:flex-1',
			'md:overflow-y-auto',
			'md:overscroll-contain',
		);
		expect(
			screen.getByRole('link', { name: 'Relay' }).parentElement,
		).toHaveClass('shrink-0');
	});

	it('WHEN the keyboard enters the page THEN the first stop is "Skip to content", which leads to a focusable wrapper around the page', async () => {
		const user = userEvent.setup();
		renderShell();

		await user.tab();

		const skipLink = screen.getByRole('link', { name: 'Skip to content' });
		expect(skipLink).toHaveFocus();
		const target = document.querySelector<HTMLElement>(
			skipLink.getAttribute('href') ?? '',
		);
		expect(target).toHaveAttribute('tabindex', '-1');
		expect(target).toContainElement(screen.getByRole('main'));
		expect(target).not.toContainElement(
			screen.getByRole('navigation', { name: 'Main' }),
		);
	});
});
