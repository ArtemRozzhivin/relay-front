import {
	HTTP_METHODS,
	HTTP_STATUS_CODES,
	REFRESH_CLIENT_TIMEOUT_MS,
	REFRESH_RETRY_MS,
	SESSION_ROUTES,
} from '@/shared/config';
import { readSignedIn } from '@/shared/lib';

import { setAccessToken } from './access-token';
import { resetSessionChannelForTests } from './session-channel';
import type { RefreshResult } from './session-events';
import { resetSessionLockForTests, withSessionLock } from './session-lock';

type RefreshOptions = { backOff?: boolean };

// Shared by every caller while pending: a second refresh would spend the single-use cookie again.
let inFlight: Promise<RefreshResult> | null = null;
let unavailableAt: number | null = null;

async function requestRefresh(): Promise<RefreshResult> {
	let response: Response;
	try {
		// The deadline frees the cross-tab lock if the request stalls.
		response = await fetch(SESSION_ROUTES.REFRESH, {
			method: HTTP_METHODS.POST,
			signal: AbortSignal.timeout(REFRESH_CLIENT_TIMEOUT_MS),
		});
	} catch {
		return 'unavailable';
	}

	if (response.status === HTTP_STATUS_CODES.UNAUTHORIZED) return 'signed-out';
	if (response.status !== HTTP_STATUS_CODES.OK) return 'unavailable';

	const session = readSignedIn(await response.json().catch(() => null));
	if (!session) return 'unavailable';

	// Held before the promise resolves, so every caller that resumes already reads the new token.
	setAccessToken(session.accessToken);
	return session;
}

// A refresh per 401 while the handler can't answer would spend the refresh budget every user shares.
function backingOff(): boolean {
	return (
		unavailableAt !== null &&
		performance.now() - unavailableAt < REFRESH_RETRY_MS
	);
}

function remember(result: RefreshResult): RefreshResult {
	unavailableAt = result === 'unavailable' ? performance.now() : null;
	return result;
}

export function refreshSession({
	backOff = false,
}: RefreshOptions = {}): Promise<RefreshResult> {
	if (inFlight) return inFlight;
	if (backOff && backingOff()) return Promise.resolve('unavailable');

	// The lock is held until the answer arrives, or two tabs would spend the same single-use cookie.
	const shared: Promise<RefreshResult> = withSessionLock(requestRefresh)
		.catch((): RefreshResult => 'unavailable')
		.then(remember)
		.finally(() => {
			// A test reset may have replaced it meanwhile; never drop a newer one.
			if (inFlight === shared) inFlight = null;
		});

	inFlight = shared;
	return shared;
}

export async function waitForRefresh(): Promise<void> {
	if (inFlight) await inFlight;
}

export function resetSessionStateForTests(): void {
	inFlight = null;
	unavailableAt = null;
	resetSessionLockForTests();
	resetSessionChannelForTests();
}
