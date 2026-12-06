import type { ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus } from '@/entities/session';

import { selectSocketStatus } from '@/shared/api';
import { toast, useModal } from '@/shared/ui';

import { AppProvider } from './Provider';

const gate = vi.hoisted(() => ({ open: true }));

// The slots change behaviour when F2.3 and F3.4 fill them (a start-up refresh,
// a socket). Markers keep this test about the tree, so it holds after that:
// the gate can be closed to stand for its loader or "Can't reach Relay" page.
vi.mock('./session-gate', async () => {
	const { createElement } = await import('react');
	return {
		SessionGate: ({ children }: { children: ReactNode }) =>
			createElement(
				'div',
				{ 'data-testid': 'session-gate' },
				gate.open ? children : null,
			),
	};
});

vi.mock('./realtime-provider', async () => {
	const { createElement } = await import('react');
	return {
		RealtimeProvider: ({ children }: { children: ReactNode }) =>
			createElement('div', { 'data-testid': 'realtime-provider' }, children),
	};
});

function StoreProbe() {
	const session = useAppSelector(selectSessionStatus);
	const socket = useAppSelector(selectSocketStatus);

	return (
		<p>
			Session {session}, socket {socket}
		</p>
	);
}

function OpensModal({ content }: { content: ReactNode }) {
	const { openModal } = useModal();

	return (
		<button
			type="button"
			onClick={() => openModal({ title: 'Cancel job?', children: content })}
		>
			Cancel job
		</button>
	);
}

function Throws(): never {
	throw new Error('render failed');
}

beforeEach(() => {
	gate.open = true;
	// next-themes and sonner read the colour scheme; jsdom has no matchMedia.
	vi.stubGlobal(
		'matchMedia',
		vi.fn((query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		})),
	);
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	act(() => toast.dismiss());
});

describe('AppProvider', () => {
	it('WHEN it wraps a page THEN the page renders inside SessionGate › RealtimeProvider', () => {
		render(
			<AppProvider>
				<p>Overview</p>
			</AppProvider>,
		);

		const realtime = within(screen.getByTestId('session-gate')).getByTestId(
			'realtime-provider',
		);
		expect(within(realtime).getByText('Overview')).toBeVisible();
	});

	it("WHEN a page reads the store THEN it gets the app's store, session and socket status included", () => {
		render(
			<AppProvider>
				<StoreProbe />
			</AppProvider>,
		);

		expect(screen.getByText('Session unknown, socket idle')).toBeVisible();
	});

	it("WHEN a modal's content reads the store THEN it gets the app's store", async () => {
		const user = userEvent.setup();
		render(
			<AppProvider>
				<OpensModal content={<StoreProbe />} />
			</AppProvider>,
		);

		await user.click(screen.getByRole('button', { name: 'Cancel job' }));

		// ModalRenderer renders the content where it sits in the tree, not where
		// openModal was called, so only a renderer inside Redux passes this.
		const dialog = await screen.findByRole('dialog', { name: 'Cancel job?' });
		expect(
			within(dialog).getByText('Session unknown, socket idle'),
		).toBeVisible();
	});

	it('WHEN a page opens a modal and the gate then hides the page THEN the modal stays open', async () => {
		const user = userEvent.setup();
		// A new element each time: React skips re-rendering an identical one.
		const page = () => (
			<AppProvider>
				<OpensModal content="This stops the job." />
			</AppProvider>
		);
		const { rerender } = render(page());

		await user.click(screen.getByRole('button', { name: 'Cancel job' }));
		expect(
			await screen.findByRole('dialog', { name: 'Cancel job?' }),
		).toBeVisible();

		gate.open = false;
		rerender(page());

		// `hidden`: the open dialog marks the rest of the page aria-hidden.
		expect(
			screen.queryByRole('button', { name: 'Cancel job', hidden: true }),
		).not.toBeInTheDocument();
		expect(screen.getByRole('dialog', { name: 'Cancel job?' })).toBeVisible();
	});

	it('WHEN the gate hides the page THEN a toast still shows', async () => {
		gate.open = false;
		render(
			<AppProvider>
				<p>Overview</p>
			</AppProvider>,
		);

		act(() => {
			toast.success('API key revoked');
		});

		expect(await screen.findByText('API key revoked')).toBeVisible();
		expect(screen.queryByText('Overview')).not.toBeInTheDocument();
	});

	it('WHEN a page throws while rendering THEN the error page replaces it', () => {
		// React reports the caught error on the console; keep the output clean.
		vi.spyOn(console, 'error').mockImplementation(() => {});

		render(
			<AppProvider>
				<Throws />
			</AppProvider>,
		);

		expect(
			screen.getByRole('heading', { name: 'Something went wrong' }),
		).toBeVisible();
		expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible();
	});
});
