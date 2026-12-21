import { type ReactNode, useEffect } from 'react';
import { useStore } from 'react-redux';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type AppStore, useAppSelector } from '@/app/store';

import {
	claimProductBatches,
	getProductBatches,
	recordSentJob,
	startSending,
	stopSending,
} from '@/features/process-products/model/product-batches';

import { selectSessionStatus, signedIn, signedOut } from '@/entities/session';

import { selectSocketStatus, sessionEnded } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { toast, useModal } from '@/shared/ui';

import { viewer } from '@/__tests__/fixtures';

import { AppProvider } from './app-provider';
import { RequireSession } from './require-session';

const gate = vi.hoisted(() => ({ open: true }));

vi.mock('./session-gate', async () => {
	const { createElement } = await import('react');
	return {
		SessionGate: ({
			children,
			passThrough = false,
		}: {
			children: ReactNode;
			passThrough?: boolean;
		}) =>
			createElement(
				'div',
				{
					'data-testid': 'session-gate',
					'data-pass-through': String(passThrough),
				},
				gate.open ? children : null,
			),
	};
});

const route = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', async (importOriginal) => ({
	...(await importOriginal<typeof import('next/navigation')>()),
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
	usePathname: () => route.pathname,
}));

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

function CapturesStore({ onStore }: { onStore: (store: AppStore) => void }) {
	const store = useStore() as AppStore;
	useEffect(() => onStore(store), [store, onStore]);
	return null;
}

function Throws(): never {
	throw new Error('render failed');
}

beforeEach(() => {
	gate.open = true;
	route.pathname = '/';
});

afterEach(() => {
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

	it.each([ROUTING_PATH.LOGIN, ROUTING_PATH.REGISTER])(
		'WHEN the address is %s THEN the gate passes the page through, its shell waiting for the session',
		(pathname) => {
			route.pathname = pathname;

			render(
				<AppProvider>
					<p>Sign in</p>
				</AppProvider>,
			);

			expect(screen.getByTestId('session-gate')).toHaveAttribute(
				'data-pass-through',
				'true',
			);
		},
	);

	it.each([
		ROUTING_PATH.HOME,
		ROUTING_PATH.JOBS,
		ROUTING_PATH.ADMIN.API_KEYS,
		'/login/help',
		'/no-such-page',
	])(
		'WHEN the address is %s THEN the gate holds the page until the session is known',
		(pathname) => {
			route.pathname = pathname;

			render(
				<AppProvider>
					<p>Overview</p>
				</AppProvider>,
			);

			expect(screen.getByTestId('session-gate')).toHaveAttribute(
				'data-pass-through',
				'false',
			);
		},
	);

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

		// `hidden`: else the dialog's aria-hidden would make this pass anyway.
		expect(
			screen.queryByRole('button', { name: 'Cancel job', hidden: true }),
		).not.toBeInTheDocument();
		expect(screen.getByRole('dialog', { name: 'Cancel job?' })).toBeVisible();
	});

	it('WHEN the session ends while a page under RequireSession has a modal open THEN the modal closes', async () => {
		const user = userEvent.setup();
		let store!: AppStore;
		render(
			<AppProvider>
				<CapturesStore
					onStore={(appStore) => {
						store = appStore;
					}}
				/>
				<RequireSession>
					<OpensModal content="This stops the job." />
				</RequireSession>
			</AppProvider>,
		);
		act(() => {
			store.dispatch(signedIn(viewer()));
		});
		await user.click(screen.getByRole('button', { name: 'Cancel job' }));
		expect(
			await screen.findByRole('dialog', { name: 'Cancel job?' }),
		).toBeVisible();

		act(() => {
			store.dispatch(sessionEnded({ reason: 'signed-out-elsewhere' }));
		});

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
	});

	it("WHEN another account's token arrives while a modal is open THEN the modal closes, and the same account's keeps it", async () => {
		const user = userEvent.setup();
		const first = viewer();
		let store!: AppStore;
		render(
			<AppProvider>
				<CapturesStore
					onStore={(appStore) => {
						store = appStore;
					}}
				/>
				<RequireSession>
					<OpensModal content="This stops the job." />
				</RequireSession>
			</AppProvider>,
		);
		act(() => {
			store.dispatch(signedIn(first));
		});
		await user.click(screen.getByRole('button', { name: 'Cancel job' }));
		expect(
			await screen.findByRole('dialog', { name: 'Cancel job?' }),
		).toBeVisible();

		act(() => {
			store.dispatch(signedIn({ ...first }));
		});
		expect(screen.getByRole('dialog', { name: 'Cancel job?' })).toBeVisible();

		act(() => {
			store.dispatch(signedIn(viewer({ id: crypto.randomUUID() })));
		});

		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
	});

	describe('the products’ kept batch keys and sent jobs', () => {
		const ACCOUNT = '2a8d5e1f-7b3c-4d9e-8f0a-1b2c3d4e5f60';
		const storedKeys = () =>
			Object.keys(window.sessionStorage).filter((key) =>
				key.startsWith('relay.product-batches.'),
			);
		const NONE = {
			kept: { 'ai.enrich': [], 'image.process': [] },
			sent: [],
		};

		function renderApp(): () => AppStore {
			let store!: AppStore;
			render(
				<AppProvider>
					<CapturesStore
						onStore={(appStore) => {
							store = appStore;
						}}
					/>
				</AppProvider>,
			);
			return () => store;
		}

		function sendSome(): void {
			startSending('ai.enrich', {
				skus: ['SKU-1'],
				key: '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77',
			});
			stopSending('ai.enrich', '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77', {
				keep: true,
			});
			recordSentJob(
				'image.process',
				{ id: '6f1c2b9e-3a4d-4e8f-9b1a-2c3d4e5f6a7b', status: 'QUEUED' },
				['SKU-2'],
			);
		}

		it.each([
			[
				'the account signs out',
				(store: AppStore) => store.dispatch(signedOut()),
			],
			[
				'the account signs out in another tab',
				(store: AppStore) =>
					store.dispatch(sessionEnded({ reason: 'signed-out-elsewhere' })),
			],
			[
				"another account's session replaces it",
				(store: AppStore) =>
					store.dispatch(signedIn(viewer({ id: crypto.randomUUID() }))),
			],
		])(
			'WHEN %s THEN they are gone from memory and the tab’s storage',
			(_when, change) => {
				const store = renderApp();
				act(() => {
					store().dispatch(signedIn(viewer({ id: ACCOUNT })));
				});
				sendSome();
				expect(storedKeys()).toHaveLength(3);

				act(() => {
					change(store());
				});

				expect(getProductBatches()).toMatchObject(NONE);
				expect(
					storedKeys().filter((key) => !key.endsWith('.owner')),
				).toStrictEqual([]);
			},
		);

		it('WHEN the session expires and the same account signs back in THEN they are kept', () => {
			const store = renderApp();
			act(() => {
				store().dispatch(signedIn(viewer({ id: ACCOUNT })));
			});
			sendSome();

			act(() => {
				store().dispatch(sessionEnded({ reason: 'expired' }));
			});
			act(() => {
				store().dispatch(signedIn(viewer({ id: ACCOUNT })));
			});

			expect(getProductBatches().kept['ai.enrich']).toHaveLength(1);
			expect(getProductBatches().sent).toHaveLength(1);
		});

		it('WHEN the session expires and another account signs in THEN they are gone', () => {
			const store = renderApp();
			act(() => {
				store().dispatch(signedIn(viewer({ id: ACCOUNT })));
			});
			sendSome();

			act(() => {
				store().dispatch(sessionEnded({ reason: 'expired' }));
			});
			act(() => {
				store().dispatch(signedIn(viewer({ id: crypto.randomUUID() })));
			});

			expect(getProductBatches()).toMatchObject(NONE);
		});

		it('WHEN the token is refreshed for the same account THEN they are kept', () => {
			const store = renderApp();
			act(() => {
				store().dispatch(signedIn(viewer({ id: ACCOUNT })));
			});
			sendSome();

			act(() => {
				store().dispatch(signedIn(viewer({ id: ACCOUNT })));
			});

			expect(getProductBatches().kept['ai.enrich']).toHaveLength(1);
			expect(getProductBatches().sent).toHaveLength(1);
		});

		it('WHEN the page loads with no session yet, then its account’s session THEN they are kept', () => {
			claimProductBatches(ACCOUNT);
			sendSome();
			const store = renderApp();

			act(() => {
				store().dispatch(signedOut());
			});
			act(() => {
				store().dispatch(signedIn(viewer({ id: ACCOUNT })));
			});

			expect(getProductBatches().kept['ai.enrich']).toHaveLength(1);
			expect(getProductBatches().sent).toHaveLength(1);
		});

		it('WHEN the page loads into another account’s session than the one they were sent under THEN they are gone', () => {
			claimProductBatches(ACCOUNT);
			sendSome();
			const store = renderApp();

			act(() => {
				store().dispatch(signedIn(viewer({ id: crypto.randomUUID() })));
			});

			expect(getProductBatches()).toMatchObject(NONE);
		});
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

		await waitFor(() =>
			expect(screen.getByText('API key revoked')).toBeVisible(),
		);
		expect(screen.queryByText('Overview')).not.toBeInTheDocument();
	});

	it('WHEN a page throws while rendering THEN the error page replaces it', () => {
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
	it('WHEN the address changes after a page threw, as Back does THEN the new page renders', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		route.pathname = '/jobs/1';
		const { rerender } = render(
			<AppProvider>
				<Throws />
			</AppProvider>,
		);

		route.pathname = '/jobs';
		rerender(
			<AppProvider>
				<p>Jobs</p>
			</AppProvider>,
		);

		expect(screen.getByText('Jobs')).toBeVisible();
	});
});
