import { type ReactElement, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import {
	render,
	renderHook,
	type RenderHookOptions,
	type RenderOptions,
	within,
} from '@testing-library/react';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import {
	NuqsTestingAdapter,
	type OnUrlUpdateFunction,
} from 'nuqs/adapters/testing';
import { vi } from 'vitest';

import { type AppStore, makeStore, type RootState } from '@/app/store';

import {
	initialSessionState,
	StartupSettledContext,
	type Viewer,
} from '@/entities/session';

import { ModalProvider, ModalRenderer } from '@/shared/ui';

import { viewer as fixtureViewer } from './fixtures/session';

export {
	FakeLockManager,
	installFakeLocks,
	removeLocks,
} from './mocks/web-locks';

export type ProviderOptions = {
	preloadedState?: Partial<RootState>;
	store?: AppStore;
	searchParams?: string | Record<string, string> | URLSearchParams;
	onUrlUpdate?: OnUrlUpdateFunction;
	withModal?: boolean;
	startupSettled?: boolean;
};

function createWrapper(
	store: AppStore,
	{
		searchParams,
		onUrlUpdate,
		withModal = false,
		startupSettled = true,
	}: ProviderOptions,
) {
	return function Providers({ children }: { children: ReactNode }) {
		return (
			<NuqsTestingAdapter
				searchParams={searchParams}
				onUrlUpdate={onUrlUpdate}
				hasMemory
			>
				<Provider store={store}>
					<StartupSettledContext value={startupSettled}>
						{withModal ? (
							<ModalProvider>
								{children}
								<ModalRenderer />
							</ModalProvider>
						) : (
							children
						)}
					</StartupSettledContext>
				</Provider>
			</NuqsTestingAdapter>
		);
	};
}

export function renderWithProviders(
	ui: ReactElement,
	{
		preloadedState,
		store = makeStore(preloadedState),
		searchParams,
		onUrlUpdate,
		withModal,
		startupSettled,
		...renderOptions
	}: ProviderOptions & Omit<RenderOptions, 'wrapper'> = {},
) {
	const wrapper = createWrapper(store, {
		searchParams,
		onUrlUpdate,
		withModal,
		startupSettled,
	});

	return { store, ...render(ui, { wrapper, ...renderOptions }) };
}

export function renderHookWithProviders<TResult, TProps>(
	hook: (props: TProps) => TResult,
	{
		preloadedState,
		store = makeStore(preloadedState),
		searchParams,
		onUrlUpdate,
		withModal,
		startupSettled,
		...hookOptions
	}: ProviderOptions & Omit<RenderHookOptions<TProps>, 'wrapper'> = {},
) {
	const wrapper = createWrapper(store, {
		searchParams,
		onUrlUpdate,
		withModal,
		startupSettled,
	});

	return { store, ...renderHook(hook, { wrapper, ...hookOptions }) };
}

export function signedInState(
	viewer: Viewer = fixtureViewer(),
): Partial<RootState> {
	return {
		session: { ...initialSessionState, status: 'signed-in', viewer },
	};
}

export function factValue(container: HTMLElement, label: string): HTMLElement {
	const term = within(container).getByText(label, { selector: 'dt *' });
	const value = term.closest('dt')?.nextElementSibling;
	if (!(value instanceof HTMLElement) || value.tagName !== 'DD') {
		throw new Error(`The fact “${label}” has no value beside its label.`);
	}
	return value;
}

/** jsdom's FormData reaches MSW as "[object FormData]": swaps in Node's; build each Blob or File after calling it. */
export async function installNodeFormData(): Promise<void> {
	// Node exports no FormData class by name; a parsed form is an instance.
	const nodeForm = await new Response('a=1', {
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
	}).formData();

	vi.stubGlobal('FormData', nodeForm.constructor);
	vi.stubGlobal('Blob', NodeBlob);
	vi.stubGlobal('File', NodeFile);
}
