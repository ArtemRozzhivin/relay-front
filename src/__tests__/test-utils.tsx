import { type ReactElement, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import {
	render,
	renderHook,
	type RenderHookOptions,
	type RenderOptions,
} from '@testing-library/react';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import {
	NuqsTestingAdapter,
	type OnUrlUpdateFunction,
} from 'nuqs/adapters/testing';
import { vi } from 'vitest';

import { type AppStore, makeStore, type RootState } from '@/app/store';

import { initialSessionState, type Viewer } from '@/entities/session';

import { ModalProvider, ModalRenderer } from '@/shared/ui';

import { viewer as fixtureViewer } from './fixtures/session';

export {
	FakeLockManager,
	installFakeLocks,
	removeLocks,
} from './mocks/web-locks';

/**
 * What `renderWithProviders` and `renderHookWithProviders` wrap the unit in,
 * mirroring `AppProvider` (nuqs › Redux › `ModalProvider`) without the
 * session gate, the socket, the theme or the toaster.
 */
export type ProviderOptions = {
	/**
	 * Slices to start from (`signedInState()` for a signed-in session); the
	 * rest start from their initial state. Ignored when `store` is given.
	 */
	preloadedState?: Partial<RootState>;
	/** A store you made yourself; a fresh `makeStore(preloadedState)` by default. */
	store?: AppStore;
	/**
	 * The URL's query string for nuqs, e.g. `'?status=RUNNING'` or
	 * `{ status: 'RUNNING' }`. Updates are kept in memory, so a component
	 * reads back what it wrote.
	 */
	searchParams?: string | Record<string, string> | URLSearchParams;
	/** Called on every URL update nuqs makes: pass a `vi.fn()` to assert them. */
	onUrlUpdate?: OnUrlUpdateFunction;
	/**
	 * Mount `ModalProvider` and `ModalRenderer`, for a unit that calls
	 * `useModal()` (it throws without the provider). Off by default.
	 */
	withModal?: boolean;
};

function createWrapper(
	store: AppStore,
	{ searchParams, onUrlUpdate, withModal = false }: ProviderOptions,
) {
	return function Providers({ children }: { children: ReactNode }) {
		return (
			<NuqsTestingAdapter
				searchParams={searchParams}
				onUrlUpdate={onUrlUpdate}
				hasMemory
			>
				<Provider store={store}>
					{withModal ? (
						<ModalProvider>
							{children}
							<ModalRenderer />
						</ModalProvider>
					) : (
						children
					)}
				</Provider>
			</NuqsTestingAdapter>
		);
	};
}

/**
 * Renders `ui` inside the app's providers: a real Redux store (fresh per call
 * unless `store` is given, so RTK Query and the slices behave as in the app),
 * nuqs's testing adapter, and, with `withModal`, the modal provider and
 * renderer. Network goes through MSW (`server.use(...)`).
 *
 * @param ui - The element under test.
 * @param options - `preloadedState`, `store`, `searchParams`, `onUrlUpdate`,
 *   `withModal`, plus RTL's render options.
 * @returns RTL's render result and the `store`, to dispatch or assert on.
 */
export function renderWithProviders(
	ui: ReactElement,
	{
		preloadedState,
		store = makeStore(preloadedState),
		searchParams,
		onUrlUpdate,
		withModal,
		...renderOptions
	}: ProviderOptions & Omit<RenderOptions, 'wrapper'> = {},
) {
	const wrapper = createWrapper(store, {
		searchParams,
		onUrlUpdate,
		withModal,
	});

	return { store, ...render(ui, { wrapper, ...renderOptions }) };
}

/**
 * `renderHook` inside the same providers as `renderWithProviders`: for an
 * entity's model hooks and features' hooks.
 *
 * @param hook - The hook under test.
 * @param options - The provider options plus `initialProps`.
 * @returns RTL's `renderHook` result and the `store`.
 */
export function renderHookWithProviders<TResult, TProps>(
	hook: (props: TProps) => TResult,
	{
		preloadedState,
		store = makeStore(preloadedState),
		searchParams,
		onUrlUpdate,
		withModal,
		...hookOptions
	}: ProviderOptions & Omit<RenderHookOptions<TProps>, 'wrapper'> = {},
) {
	const wrapper = createWrapper(store, {
		searchParams,
		onUrlUpdate,
		withModal,
	});

	return { store, ...renderHook(hook, { wrapper, ...hookOptions }) };
}

/**
 * A preloaded state with the session `signed-in` and a viewer, for
 * `renderWithProviders(ui, { preloadedState: signedInState() })`. The store
 * only: a test that needs a Bearer on its requests also calls
 * `setAccessToken(fakeAccessToken())` (the setup clears it after the test).
 *
 * @param viewer - Who is signed in; the fixture viewer by default.
 */
export function signedInState(
	viewer: Viewer = fixtureViewer(),
): Partial<RootState> {
	return {
		session: { ...initialSessionState, status: 'signed-in', viewer },
	};
}

/**
 * Swaps jsdom's `FormData`, `Blob` and `File` for Node's, with
 * `vi.stubGlobal`, until the end of the test. jsdom's `FormData` reaches MSW
 * as the text `[object FormData]`; Node's is sent as multipart with its
 * fields in order (spike F0.5). Build the form's `Blob` or `File` **after**
 * calling it, so it is Node's too. For the uploader's field-order test (F4.3).
 */
export async function installNodeFormData(): Promise<void> {
	// Node exports no `FormData` class by name; a parsed form is an instance.
	const nodeForm = await new Response('a=1', {
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
	}).formData();

	vi.stubGlobal('FormData', nodeForm.constructor);
	vi.stubGlobal('Blob', NodeBlob);
	vi.stubGlobal('File', NodeFile);
}
