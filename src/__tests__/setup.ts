// Keep imports narrow: a module loaded here is cached before a test's vi.mock can replace it.
import '@testing-library/jest-dom';

import * as matchers from '@testing-library/jest-dom/matchers';
import { cleanup } from '@testing-library/react';
import { AsyncLocalStorage } from 'node:async_hooks';
import { transferableAbortController } from 'node:util';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';

import { resetProductBatchesForTests } from '@/features/process-products/model/batch-state';

import { forgetEarlyJobEvents } from '@/entities/job/model/early-job-events';

import {
	clearAccessToken,
	resetSessionStateForTests,
} from '@/shared/api/session';

import { resetSocketIoMock } from './mocks/socket-io-client';
import { installFakeLocks } from './mocks/web-locks';

expect.extend(matchers);

const isBrowser = typeof window !== 'undefined';

// Next's runtime sets it; NextRequest and NextResponse throw without it.
(globalThis as { AsyncLocalStorage?: unknown }).AsyncLocalStorage ??=
	AsyncLocalStorage;

if (isBrowser) {
	// RTK can notify the store up to 600 ms after a file's last test (its 500 ms subscription sync,
	// then a 100 ms fallback timer) and call cancelAnimationFrame after Vitest has deleted jsdom's
	// globals. jsdom's own copy shadows this one until then.
	Object.defineProperty(
		Object.getPrototypeOf(globalThis),
		'cancelAnimationFrame',
		{
			value: () => {},
			configurable: true,
			writable: true,
		},
	);

	// jsdom has no pointer capture or scrolling, which Radix Select calls when it opens.
	Element.prototype.hasPointerCapture ??= () => false;
	Element.prototype.releasePointerCapture ??= () => {};
	Element.prototype.scrollIntoView ??= () => {};

	// A class, not a vi.fn(), so a test's vi.resetAllMocks() can't empty it.
	globalThis.ResizeObserver = class ResizeObserverStub {
		observe(): void {}
		unobserve(): void {}
		disconnect(): void {}
	};

	// jsdom has no matchMedia, which next-themes and sonner read. A test that needs a match stubs its own.
	globalThis.matchMedia = (query: string): MediaQueryList => ({
		matches: false,
		media: query,
		onchange: null,
		addListener: () => {},
		removeListener: () => {},
		addEventListener: () => {},
		removeEventListener: () => {},
		dispatchEvent: () => false,
	});

	installSignalBridgingRequest();
}

// Imported after the bridge: MSW's interceptor extends the global Request at import time.
const { server, assertNoUnhandledRequests } =
	await import('@/shared/api/msw/server');
const { takeContractFailure, watchRelayContract } =
	await import('@/shared/api/msw/contract');

watchRelayContract(server.events);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));

beforeEach(() => {
	if (isBrowser) installFakeLocks();
});

afterEach(async () => {
	cleanup();
	server.resetHandlers();
	clearAccessToken();
	resetSessionStateForTests();
	forgetEarlyJobEvents();
	resetProductBatchesForTests();
	resetSocketIoMock();
	vi.unstubAllGlobals();
	// Last, so the resets above run even when they fail the test.
	const offContract = await takeContractFailure();
	assertNoUnhandledRequests();
	if (offContract !== null) throw new Error(offContract);
});

afterAll(() => server.close());

// jsdom replaces AbortSignal but not Node's Request, which refuses a foreign signal.
function installSignalBridgingRequest(): void {
	const NativeRequest = globalThis.Request;
	// jsdom has replaced the global AbortController; node:util still hands out Node's.
	const NativeAbortController = transferableAbortController()
		.constructor as typeof AbortController;
	// Loose type: TypeScript sees every AbortSignal as the DOM's, so instanceof would narrow the foreign one away.
	const NativeAbortSignal: Function = new NativeAbortController().signal
		.constructor;

	function bridge(init: RequestInit | undefined): RequestInit | undefined {
		const signal = init?.signal;
		if (!signal || signal instanceof NativeAbortSignal) return init;

		const native = new NativeAbortController();
		if (signal.aborted) native.abort(signal.reason);
		else {
			signal.addEventListener('abort', () => native.abort(signal.reason), {
				once: true,
			});
		}
		return { ...init, signal: native.signal };
	}

	class SignalBridgingRequest extends NativeRequest {
		constructor(input: RequestInfo | URL, init?: RequestInit) {
			super(input, bridge(init));
		}
	}

	// Assigned, not vi.stubGlobal-ed, so a test's vi.unstubAllGlobals() can't remove it.
	globalThis.Request = SignalBridgingRequest;
}
