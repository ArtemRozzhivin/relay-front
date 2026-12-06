/**
 * Vitest setup (C10), run before every test file: jsdom files and
 * `// @vitest-environment node` files alike, so every browser-only line is
 * guarded by `typeof window !== 'undefined'`. What it installs, and why
 * (spike F0.5):
 *
 * - **jest-dom matchers** (`toBeInTheDocument`, …).
 * - **`ResizeObserver`** (jsdom only): jsdom has none; Radix measures with it.
 * - **`globalThis.AsyncLocalStorage`** (both, unless already set): Next's
 *   runtime sets it, and without it `NextRequest`/`NextResponse` throw
 *   "AsyncLocalStorage accessed in runtime where it is not available", so a
 *   node-environment test of a route handler or `proxy.ts` (with
 *   `next/experimental/testing/server`) couldn't run.
 * - **A `Request` that accepts jsdom's `AbortSignal`** (jsdom only): jsdom
 *   replaces `AbortController`/`AbortSignal` but not Node's `Request`, which
 *   refuses a foreign signal ("Expected signal … to be an instance of
 *   AbortSignal"), so every `fetchBaseQuery` request and every `fetch` with a
 *   signal failed. The subclass hands Node's `Request` a native signal that
 *   aborts with the foreign one. Assigned, not `vi.stubGlobal`-ed, so a test's
 *   `vi.unstubAllGlobals()` can't take it away; installed before MSW loads,
 *   because MSW's fetch interceptor extends the `Request` it finds then.
 * - **A fake `navigator.locks`** (jsdom only, before each test): jsdom has no
 *   Web Locks. A FIFO `FakeLockManager` through `installFakeLocks()`; a test
 *   takes it away with `removeLocks()` (`./mocks/web-locks`). Node has a
 *   real one, so node files get none: they install their own.
 * - **MSW** with `onUnhandledRequest: 'error'`, and a request that reached no
 *   handler fails the test (`assertNoUnhandledRequests`), even when the code
 *   under test caught the network error.
 * - **After each test:** RTL `cleanup`, `server.resetHandlers()`, the token
 *   holder cleared, the session client's module state reset (in-flight
 *   refresh, lock queue, channel), the socket.io mock forgotten, and
 *   `vi.unstubAllGlobals()`: a test's own `vi.stubGlobal` lasts one test, so
 *   stub in `beforeEach`, never `beforeAll`.
 *
 * `BroadcastChannel` and `crypto.randomUUID` exist in both environments: no
 * polyfill. Keep Vitest's default `forks` pool: under `threads`,
 * `BroadcastChannel` messages leak between files.
 *
 * Imports stay narrow on purpose: a module this file loads is cached before
 * the test file runs, so a test's `vi.mock` can no longer replace it. Never
 * import `@/shared/api` (its barrel loads socket.io-client), `@/shared/ui` or
 * `@/app/*` here.
 */
import '@testing-library/jest-dom';

import * as matchers from '@testing-library/jest-dom/matchers';
import { cleanup } from '@testing-library/react';
import { AsyncLocalStorage } from 'node:async_hooks';
import { transferableAbortController } from 'node:util';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';

import {
	clearAccessToken,
	resetSessionStateForTests,
} from '@/shared/api/session';

import { resetSocketIoMock } from './mocks/socket-io-client';
import { installFakeLocks } from './mocks/web-locks';

expect.extend(matchers);

const isBrowser = typeof window !== 'undefined';

(globalThis as { AsyncLocalStorage?: unknown }).AsyncLocalStorage ??=
	AsyncLocalStorage;

if (isBrowser) {
	// A class, not a `vi.fn()`: a test's `vi.resetAllMocks()` can't empty it.
	globalThis.ResizeObserver = class ResizeObserverStub {
		observe(): void {}
		unobserve(): void {}
		disconnect(): void {}
	};

	installSignalBridgingRequest();
}

// Loaded only now, after the bridge: MSW's interceptor class extends the
// global `Request` at import time.
const { server, assertNoUnhandledRequests } =
	await import('@/shared/api/msw/server');

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));

beforeEach(() => {
	if (isBrowser) installFakeLocks();
});

afterEach(() => {
	cleanup();
	server.resetHandlers();
	clearAccessToken();
	resetSessionStateForTests();
	resetSocketIoMock();
	vi.unstubAllGlobals();
	// Last, so the resets above happen even when it fails the test.
	assertNoUnhandledRequests();
});

afterAll(() => server.close());

/**
 * Replaces the global `Request` with a subclass that swaps a foreign (jsdom)
 * `AbortSignal` in `init.signal` for a native one, aborted with the same
 * reason when the foreign one aborts.
 */
function installSignalBridgingRequest(): void {
	const NativeRequest = globalThis.Request;
	// jsdom has replaced the global `AbortController` by now; `node:util` still
	// hands out Node's own.
	const NativeAbortController = transferableAbortController()
		.constructor as typeof AbortController;
	// Typed loosely: to TypeScript every `AbortSignal` is the DOM's, so an
	// `instanceof typeof AbortSignal` check would narrow the foreign one away.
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

	globalThis.Request = SignalBridgingRequest;
}
