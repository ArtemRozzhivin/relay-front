import type { ComponentType, ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

import { AppProvider } from '@/app/providers';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

const route = vi.hoisted(() => ({ pathname: '/' }));
const gate = vi.hoisted(() => ({ passThrough: false }));

vi.mock('@/app/providers/session-gate', () => ({
	SessionGate: ({ passThrough = false }: { passThrough?: boolean }) => {
		gate.passThrough = passThrough;
		return null;
	},
}));

vi.mock('next/navigation', async (importOriginal) => ({
	...(await importOriginal<typeof import('next/navigation')>()),
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
	usePathname: () => route.pathname,
}));

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));

const PAGES = readdirSync(APP_DIR, { recursive: true, encoding: 'utf8' })
	.filter((file) => path.basename(file) === 'page.tsx')
	.map((file) => ({
		file,
		pathname: `/${file
			.split(path.sep)
			.slice(0, -1)
			.filter((segment) => !/^\(.+\)$/.test(segment))
			.map((segment) => (/^\[.+\]$/.test(segment) ? 'some-id' : segment))
			.join('/')}`,
	}));

function gatePassesThrough(pathname: string): boolean {
	route.pathname = pathname;
	gate.passThrough = false;
	const { unmount } = render(<AppProvider>{null}</AppProvider>);
	const passThrough = gate.passThrough;
	unmount();
	return passThrough;
}

describe('pages the session gate passes through', () => {
	it('WHEN a page is one the gate renders before the session is known THEN it shows nothing to act on until the start-up refresh has answered', async () => {
		const passedThrough = PAGES.filter(({ pathname }) =>
			gatePassesThrough(pathname),
		);
		expect(passedThrough.map(({ pathname }) => pathname)).toContain('/login');

		for (const { file, pathname } of passedThrough) {
			route.pathname = pathname;
			const { default: Page } = (await import(
				/* @vite-ignore */ path.join(APP_DIR, file)
			)) as { default: ComponentType<{ children?: ReactNode }> };

			const { container, unmount } = renderWithProviders(<Page />, {
				preloadedState: signedInState(),
				startupSettled: false,
			});

			expect(screen.getByRole('status'), file).toHaveTextContent('Loading...');
			expect(container.querySelector('form, input, button'), file).toBeNull();
			unmount();
		}
	});
});
