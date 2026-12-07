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

// Shared by every caller while pending: a second refresh would spend the single-use cookie again.
let inFlight: Promise<RefreshResult> | null = null;

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string =>
	typeof value === 'string' && value !== '';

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
		// The deadline frees the cross-tab lock if the request stalls.
		response = await fetch(SESSION_ROUTES.REFRESH, {
			method: 'POST',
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

export function refreshSession(): Promise<RefreshResult> {
	if (inFlight) return inFlight;

	// The lock is held until the answer arrives, or two tabs would spend the same single-use cookie.
	const shared: Promise<RefreshResult> = withSessionLock(requestRefresh)
		.catch((): RefreshResult => 'unavailable')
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
	resetSessionLockForTests();
	resetSessionChannelForTests();
}
