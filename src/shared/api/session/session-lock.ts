/**
 * The name of the Web Lock every refresh and every sign-out runs under, in
 * every tab of this origin (`docs/specs/session.md` §6, §7).
 *
 * Why one name for both, browser-wide: the refresh cookie works once and every
 * tab shares it, so two refreshes at once would spend it twice (R4,
 * SESSION-08), and a refresh during a sign-out could mint a token after the
 * revocation (L7).
 */
export const SESSION_LOCK_NAME = 'relay-refresh';

const MISSING_LOCKS_WARNING =
	'Relay: navigator.locks is missing (not a secure context, e.g. a LAN address over HTTP). ' +
	'Session refreshes are serialised in this tab only, so tabs may race for the refresh cookie. ' +
	'Serve the dashboard over HTTPS or http://localhost.';

const noop = (): void => undefined;

// The L9 stand-in for the lock: one promise chain per tab. Each callback
// starts once the one before it settled, whether it resolved or threw.
let queueTail: Promise<void> = Promise.resolve();
let warned = false;

function lockManager(): LockManager | undefined {
	// Read on every call, not once at import: `navigator.locks` exists only in a
	// secure context (SESSION-19), and tests swap it.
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

/**
 * Runs `fn` while holding the `relay-refresh` lock, the one `refreshSession()`
 * holds, so neither runs while the other does. Sign-out uses it (L7,
 * `docs/specs/session.md` §7).
 *
 * Without `navigator.locks` (an insecure context, L9) a per-tab queue stands
 * in for the lock and one `console.warn` per tab says so: `fn` waits for this
 * tab's in-flight refresh, and a refresh asked for while `fn` runs starts
 * after it. Other tabs aren't held back.
 *
 * Never await `refreshSession()` inside `fn`: it waits for this lock, which
 * `fn` holds, so the two would wait for each other forever.
 *
 * @param fn - The work to run under the lock. The lock is released once the
 *   promise it returns settles.
 * @returns What `fn` resolves with.
 * @throws Whatever `fn` throws or rejects with; the lock is released all the
 *   same.
 */
export async function withSessionLock<T>(fn: () => Promise<T>): Promise<T> {
	const locks = lockManager();

	if (locks) return await locks.request(SESSION_LOCK_NAME, () => fn());

	warnOnce();
	return await enqueue(fn);
}

/**
 * Forgets the per-tab queue and the warning flag. Test-only: called through
 * `resetSessionStateForTests()`.
 */
export function resetSessionLockForTests(): void {
	queueTail = Promise.resolve();
	warned = false;
}
