// Imports only vitest: setup.ts loads this before a test's vi.mock can replace anything.
import { vi } from 'vitest';

const REAL_NAVIGATOR = Symbol('relay.realNavigator');

type Waiter = { resolve: () => void };

export class FakeLockManager implements LockManager {
	private readonly held = new Set<string>();
	private readonly queues = new Map<string, Waiter[]>();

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
		if (options.mode === 'shared' || options.steal) {
			throw new Error(
				'FakeLockManager supports exclusive locks only (no shared or steal)',
			);
		}

		this.requested.push(name);

		if (options.ifAvailable && this.isTaken(name)) {
			return await callback(null);
		}

		await this.acquire(name, options.signal);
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

	private acquire(name: string, signal?: AbortSignal): Promise<void> {
		if (signal?.aborted) return Promise.reject(signal.reason);
		if (!this.isTaken(name)) {
			this.held.add(name);
			return Promise.resolve();
		}

		return new Promise<void>((resolve, reject) => {
			const queue = this.queues.get(name) ?? [];
			// As in browsers, the signal only cancels a wait: once granted, it changes nothing.
			const onAbort = () => {
				const at = queue.indexOf(waiter);
				if (at === -1) return;
				queue.splice(at, 1);
				if (queue.length === 0) this.queues.delete(name);
				reject(signal?.reason);
			};
			const waiter: Waiter = {
				resolve: () => {
					signal?.removeEventListener('abort', onAbort);
					resolve();
				},
			};
			signal?.addEventListener('abort', onAbort, { once: true });
			queue.push(waiter);
			this.queues.set(name, queue);
		});
	}

	private release(name: string): void {
		const queue = this.queues.get(name);
		const next = queue?.shift();
		if (queue?.length === 0) this.queues.delete(name);

		// Handed straight to the next waiter, so no new request slips in between queued ones.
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

// jsdom's Navigator reads its internals through `this`, so a copy breaks it: proxy the real one.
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

export function installFakeLocks<
	TManager extends LockManager = FakeLockManager,
>(manager?: TManager): TManager {
	const installed = manager ?? (new FakeLockManager() as unknown as TManager);
	stubLocks(installed);
	return installed;
}

export function removeLocks(): void {
	stubLocks(undefined);
}
