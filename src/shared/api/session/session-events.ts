import { createAction, type Dispatch } from '@reduxjs/toolkit';

import type { AuthUser, SignedIn } from '@/shared/types';

import { clearAccessToken } from './access-token';

export type { AuthUser, SignedIn };

export type RefreshResult = SignedIn | 'signed-out' | 'unavailable';

export type SessionEndReason = 'expired' | 'signed-out-elsewhere';

export type SessionEndedPayload = { reason: SessionEndReason };

export const sessionEnded = createAction<SessionEndedPayload>(
	'session/sessionEnded',
);

export function endSessionHere(
	dispatch: Dispatch,
	reason: SessionEndReason,
): void {
	clearAccessToken();
	dispatch(sessionEnded({ reason }));
}
