// @vitest-environment node
// Node 24+ has a real `navigator.locks`; each test installs its own fake (or
// none, for the L9 case), so these pass with or without the harness polyfill.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	resetSessionLockForTests,
	SESSION_LOCK_NAME,
	withSessionLock,
} from './session-lock';

type Deferred = { promise: Promise<void>; resolve: () => void };

function deferred(): Deferred {
	let resolve!: () => void;
	const promise = new Promise<void>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

const settle = () => new Promise<void>((done) => setTimeout(done, 20));

// A FIFO, exclusive lock per name, as the Web Locks API grants one.
function createFakeLocks() {
	const tails = new Map<string, Promise<void>>();
	const requested: string[] = [];

	const request = (name: string, callback: (lock: Lock | null) => unknown) => {
		requested.push(name);
		const run = (tails.get(name) ?? Promise.resolve()).then(() =>
			callback({ name, mode: 'exclusive' } as Lock),
		);
		tails.set(
			name,
			run.then(
				() => undefined,
				() => undefined,
			),
		);
		return run;
	};

	return { requested, manager: { request } as unknown as LockManager };
}

let fakeLocks: LockManager | undefined;

function installLocks(locks: LockManager | undefined): void {
	fakeLocks = locks;
	vi.stubGlobal(
		'navigator',
		new Proxy(navigator, {
			get: (target, property) =>
				property === 'locks'
					? fakeLocks
					: Reflect.get(target, property, target),
			has: (target, property) =>
				property === 'locks'
					? fakeLocks !== undefined
					: Reflect.has(target, property),
		}),
	);
}

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
	resetSessionLockForTests();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('withSessionLock — with navigator.locks', () => {
	it("WHEN called THEN fn runs under the 'relay-refresh' lock and its value comes back", async () => {
		const fake = createFakeLocks();
		installLocks(fake.manager);

		await expect(withSessionLock(async () => 'done')).resolves.toBe('done');

		expect(SESSION_LOCK_NAME).toBe('relay-refresh');
		expect(fake.requested).toStrictEqual(['relay-refresh']);
		expect(warn).not.toHaveBeenCalled();
	});

	it('WHEN two callers ask at once THEN the second starts only after the first settles', async () => {
		installLocks(createFakeLocks().manager);
		const order: string[] = [];
		const gate = deferred();

		const first = withSessionLock(async () => {
			order.push('first:start');
			await gate.promise;
			order.push('first:end');
		});
		const second = withSessionLock(async () => {
			order.push('second:start');
		});
		await settle();

		expect(order).toStrictEqual(['first:start']);

		gate.resolve();
		await Promise.all([first, second]);
		expect(order).toStrictEqual(['first:start', 'first:end', 'second:start']);
	});

	it('WHEN fn rejects THEN the caller gets the rejection and the lock is released', async () => {
		installLocks(createFakeLocks().manager);

		const failing = withSessionLock(async () => {
			throw new Error('logout failed');
		});
		const next = withSessionLock(async () => 'next');

		await expect(failing).rejects.toThrow('logout failed');
		await expect(next).resolves.toBe('next');
	});
});

describe('withSessionLock — without navigator.locks (L9)', () => {
	it('WHEN two callers ask at once THEN a per-tab queue runs them one after the other', async () => {
		installLocks(undefined);
		const order: string[] = [];
		const gate = deferred();

		const first = withSessionLock(async () => {
			order.push('first:start');
			await gate.promise;
			order.push('first:end');
			return 1;
		});
		const second = withSessionLock(async () => {
			order.push('second:start');
			return 2;
		});
		await settle();

		expect(order).toStrictEqual(['first:start']);

		gate.resolve();
		await expect(Promise.all([first, second])).resolves.toStrictEqual([1, 2]);
		expect(order).toStrictEqual(['first:start', 'first:end', 'second:start']);
	});

	it('WHEN used several times THEN it warns once per tab', async () => {
		installLocks(undefined);

		await withSessionLock(async () => undefined);
		await withSessionLock(async () => undefined);

		expect(warn).toHaveBeenCalledTimes(1);
		expect(String(warn.mock.calls[0]?.[0])).toContain('navigator.locks');
	});

	it('WHEN a callback throws THEN the queue still runs the next one', async () => {
		installLocks(undefined);

		const failing = withSessionLock(async () => {
			throw new Error('boom');
		});
		const next = withSessionLock(async () => 'next');

		await expect(failing).rejects.toThrow('boom');
		await expect(next).resolves.toBe('next');
	});

	it('WHEN the state is reset THEN a hung queue is dropped and the warning comes again', async () => {
		installLocks(undefined);
		void withSessionLock(() => new Promise<void>(() => undefined));

		resetSessionLockForTests();

		await expect(withSessionLock(async () => 'free')).resolves.toBe('free');
		expect(warn).toHaveBeenCalledTimes(2);
	});
});
