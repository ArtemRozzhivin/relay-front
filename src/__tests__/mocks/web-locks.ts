import { vi } from 'vitest';

// Kept apart from `test-utils.tsx` on purpose: `setup.ts` installs the fake
// before every jsdom test, and anything `setup.ts` imports is loaded before a
// test file's `vi.mock(...)` can replace it. `test-utils.tsx` pulls in the
// store and `@/shared/api` (socket.io-client included), so this file imports
// only `vitest`.

// Lets a later install find the real navigator under an earlier proxy, so
// proxies never stack.
const REAL_NAVIGATOR = Symbol('relay.realNavigator');

type Waiter = { resolve: () => void };

/**
 * A FIFO, exclusive `LockManager` for jsdom, which has none (spike F0.5).
 * Supports what the session client uses: `request(name, callback)` and
 * `request(name, { ifAvailable: true }, callback)`. The lock is released
 * when the callback's promise settles, resolved or rejected; the next
 * request for that name then gets it, in the order they asked.
 *
 * Only exclusive locks: `mode: 'shared'`, `steal` and `signal` throw, so a
 * test never passes on semantics this fake doesn't have.
 */
export class FakeLockManager implements LockManager {
	private readonly held = new Set<string>();
	private readonly queues = new Map<string, Waiter[]>();

	/** Every name asked for, in order (granted or not), for assertions. */
	readonly requested: string[] = [];

	request<T>(name: string, callback: LockGrantedCallback<T>): Promise<T>;
	request<T>(
		name: string,
		options: LockOptions,
		callback: LockGrantedCallback<T>,
	): Promise<T>;
	async request<T>(
		name: string,
		optionsOrCallback: LockOptions | LockGrantedCallback<T>,
		maybeCallback?: LockGrantedCallback<T>,
	): Promise<T> {
		const options =
			typeof optionsOrCallback === 'function' ? {} : optionsOrCallback;
		const callback =
			typeof optionsOrCallback === 'function'
				? optionsOrCallback
				: maybeCallback;

		if (!callback) throw new TypeError('FakeLockManager: no callback');
		if (options.mode === 'shared' || options.steal || options.signal) {
			throw new Error(
				'FakeLockManager supports exclusive locks only (no shared, steal or signal)',
			);
		}

		this.requested.push(name);

		if (options.ifAvailable && this.isTaken(name)) {
			return await callback(null);
		}

		await this.acquire(name);
		try {
			return await callback({ name, mode: 'exclusive' });
		} finally {
			this.release(name);
		}
	}

	async query(): Promise<LockManagerSnapshot> {
		return {
			held: [...this.held].map((name) => ({ name, mode: 'exclusive' })),
			pending: [...this.queues].flatMap(([name, waiters]) =>
				waiters.map(() => ({ name, mode: 'exclusive' as const })),
			),
		};
	}

	private isTaken(name: string): boolean {
		return this.held.has(name) || (this.queues.get(name)?.length ?? 0) > 0;
	}

	private acquire(name: string): Promise<void> {
		if (!this.isTaken(name)) {
			this.held.add(name);
			return Promise.resolve();
		}

		return new Promise<void>((resolve) => {
			const queue = this.queues.get(name) ?? [];
			queue.push({ resolve });
			this.queues.set(name, queue);
		});
	}

	private release(name: string): void {
		const queue = this.queues.get(name);
		const next = queue?.shift();
		if (queue?.length === 0) this.queues.delete(name);

		// Handed straight to the next waiter, so no third request can slip in
		// between two queued ones.
		if (next) next.resolve();
		else this.held.delete(name);
	}
}

function realNavigator(): Navigator {
	const current = globalThis.navigator as Navigator & {
		[REAL_NAVIGATOR]?: Navigator;
	};
	return current[REAL_NAVIGATOR] ?? current;
}

// jsdom's Navigator reads its internals through `this`: a plain object or a
// spread copy breaks its getters and methods (F0.5). A Proxy over the real one
// that answers only `locks` keeps both working.
function stubLocks(locks: LockManager | undefined): void {
	const target = realNavigator();

	vi.stubGlobal(
		'navigator',
		new Proxy(target, {
			get: (real, property) => {
				if (property === REAL_NAVIGATOR) return real;
				if (property === 'locks') return locks;

				const value: unknown = Reflect.get(real, property, real);
				return typeof value === 'function' ? value.bind(real) : value;
			},
			has: (real, property) =>
				property === 'locks'
					? locks !== undefined
					: Reflect.has(real, property),
		}),
	);
}

/**
 * Puts a `FakeLockManager` (or the one given) at `navigator.locks` with
 * `vi.stubGlobal`, until `vi.unstubAllGlobals()`. The setup installs a fresh
 * one before every jsdom test; call it yourself in a
 * `// @vitest-environment node` file, or to swap in a manager you hold.
 *
 * @param manager - The manager to install; a new `FakeLockManager` by default.
 * @returns The installed manager, to inspect (`requested`, `query()`).
 */
export function installFakeLocks<
	TManager extends LockManager = FakeLockManager,
>(manager?: TManager): TManager {
	const installed = manager ?? (new FakeLockManager() as unknown as TManager);
	stubLocks(installed);
	return installed;
}

/**
 * Takes `navigator.locks` away (`'locks' in navigator` is `false`), as in an
 * insecure context: the L9 path of `withSessionLock`. Undone by
 * `vi.unstubAllGlobals()`, which the setup runs after each test.
 */
export function removeLocks(): void {
	stubLocks(undefined);
}
