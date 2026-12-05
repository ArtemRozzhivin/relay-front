import {
	HTTP_STATUS_CODES,
	REFRESH_CLIENT_TIMEOUT_MS,
	SESSION_ROUTES,
} from '@/shared/config';
import type { SignedIn } from '@/shared/types';

import { setAccessToken } from './access-token';
import { resetSessionChannelForTests } from './session-channel';
import type { RefreshResult } from './session-events';
import { resetSessionLockForTests, withSessionLock } from './session-lock';

// Every caller in this tab (start-up, the proactive timer, the base query, the
// socket, Retry) shares this one promise while it is pending: a second refresh
// would spend the single-use cookie the first one already spent (R4).
let inFlight: Promise<RefreshResult> | null = null;

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string =>
	typeof value === 'string' && value !== '';

// The refresh handler's success body is bare `{ accessToken, user }` (L6).
// Anything else is treated as no answer: the session may still be good.
function readSignedIn(body: unknown): SignedIn | null {
	if (!isObject(body) || !isText(body.accessToken) || !isObject(body.user)) {
		return null;
	}

	const { user } = body;
	if (!isText(user.id) || !isText(user.email) || !isText(user.role)) {
		return null;
	}

	return { accessToken: body.accessToken, user: user as SignedIn['user'] };
}

async function requestRefresh(): Promise<RefreshResult> {
	let response: Response;
	try {
		// Same origin, so the browser sends the `relay_rt` cookie by default; no
		// `credentials` option and no body (`docs/specs/session.md` §6). The
		// deadline frees the lock if the request stalls; it reads as no answer.
		response = await fetch(SESSION_ROUTES.REFRESH, {
			method: 'POST',
			signal: AbortSignal.timeout(REFRESH_CLIENT_TIMEOUT_MS),
		});
	} catch {
		return 'unavailable';
	}

	// Only the handler's 401 ends a session; its 429 and 503 mean "try again
	// shortly" (SESSION-17).
	if (response.status === HTTP_STATUS_CODES.UNAUTHORIZED) return 'signed-out';
	if (response.status !== HTTP_STATUS_CODES.OK) return 'unavailable';

	const session = readSignedIn(await response.json().catch(() => null));
	if (!session) return 'unavailable';

	// Held before the promise resolves, so every caller that resumes after it,
	// and every holder subscriber, already reads the new token.
	setAccessToken(session.accessToken);
	return session;
}

/**
 * Asks this app's refresh handler (`POST /api/session/refresh`) for a new
 * access token, spending the refresh cookie (SESSION-08,
 * `docs/specs/session.md` §6).
 *
 * - Runs inside the `relay-refresh` Web Lock, held until the answer and its
 *   `Set-Cookie` have arrived, so another tab's refresh sends the new cookie,
 *   never the spent one. Without `navigator.locks` a per-tab queue stands in
 *   (see `withSessionLock`).
 * - Every caller in the tab gets the same promise while one is pending; the
 *   next call after it settles starts a new refresh.
 *
 * Side effect: on a session the token is put in the holder
 * (`setAccessToken`) **before** the promise resolves. A `'signed-out'` doesn't
 * clear the holder: the caller ends the session (`sessionEnded`).
 *
 * @returns `SignedIn` (`200`); `'signed-out'` (`401`: the session is over);
 *   `'unavailable'` (any other status, a body that isn't `SignedIn`, or no
 *   answer: still signed in, try again later). Never rejects.
 */
export function refreshSession(): Promise<RefreshResult> {
	if (inFlight) return inFlight;

	const shared: Promise<RefreshResult> = withSessionLock(requestRefresh)
		// Only the lock manager itself can reject here: no answer, as far as
		// the caller can tell.
		.catch((): RefreshResult => 'unavailable')
		.finally(() => {
			// A test reset may have replaced it meanwhile; never drop a newer one.
			if (inFlight === shared) inFlight = null;
		});

	inFlight = shared;
	return shared;
}

/**
 * Resolves once this tab's in-flight refresh has settled, at once when none
 * is pending. The base query waits on it before sending, so a request carries
 * the newest token (`docs/specs/session.md` §5 step 1). Never rejects.
 */
export async function waitForRefresh(): Promise<void> {
	if (inFlight) await inFlight;
}

/**
 * Forgets the session client's module state: the in-flight refresh, the
 * per-tab lock queue and its warning flag, and the tab's `relay-auth` channel
 * (closed). It leaves the token holder alone (`clearAccessToken` does that).
 * Test-only: the harness calls it after each test (F1.9).
 */
export function resetSessionStateForTests(): void {
	inFlight = null;
	resetSessionLockForTests();
	resetSessionChannelForTests();
}
