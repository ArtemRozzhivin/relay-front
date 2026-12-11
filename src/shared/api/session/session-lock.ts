// One lock for refresh and sign-out: a refresh during sign-out could mint a token after the revocation.
export const SESSION_LOCK_NAME = 'relay-refresh';

const MISSING_LOCKS_WARNING =
	'Relay: navigator.locks is missing (not a secure context, e.g. a LAN address over HTTP). ' +
	'Session refreshes are serialised in this tab only, so tabs may race for the refresh cookie. ' +
	'Serve the dashboard over HTTPS or http://localhost.';

const noop = (): void => undefined;

let queueTail: Promise<void> = Promise.resolve();
let warned = false;

function lockManager(): LockManager | undefined {
	// Read on every call, not at import: tests swap navigator.locks.
	return typeof navigator === 'undefined' ? undefined : navigator.locks;
}

function warnOnce(): void {
	if (warned) return;
	warned = true;
	console.warn(MISSING_LOCKS_WARNING);
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
	const run = queueTail.then(() => fn());
	queueTail = run.then(noop, noop);
	return run;
}

type SessionLockOptions = { waitMs?: number };

/** Never await refreshSession() inside fn: it waits for this lock, so the two would deadlock. */
export async function withSessionLock<T>(
	fn: () => Promise<T>,
	{ waitMs }: SessionLockOptions = {},
): Promise<T> {
	const locks = lockManager();

	if (locks) {
		if (waitMs === undefined) {
			return await locks.request(SESSION_LOCK_NAME, () => fn());
		}
		const signal = AbortSignal.timeout(waitMs);
		return await locks.request(SESSION_LOCK_NAME, { signal }, () => fn());
	}

	warnOnce();
	// No wait bound here: only this tab's own holders queue, and each has its own deadline.
	return await enqueue(fn);
}

/** Runs fn under the lock, or without it when the lock fails or waitMs passes before the grant. Never runs fn twice. */
export async function withSessionLockOrWithout<T>(
	fn: () => Promise<T>,
	options: SessionLockOptions = {},
): Promise<T> {
	let started: Promise<T> | null = null;
	// Set before fn runs, so a synchronous throw from fn still counts as started.
	const run = (): Promise<T> => (started ??= Promise.resolve().then(fn));

	try {
		return await withSessionLock(run, options);
	} catch {
		// Once fn has started, its own outcome stands: a second run would send its request again.
		return await (started ?? run());
	}
}

export function resetSessionLockForTests(): void {
	queueTail = Promise.resolve();
	warned = false;
}
