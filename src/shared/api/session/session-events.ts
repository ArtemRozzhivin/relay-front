import { createAction } from '@reduxjs/toolkit';

import type { AuthUser, SignedIn } from '@/shared/types';

export type { AuthUser, SignedIn };

export type RefreshResult = SignedIn | 'signed-out' | 'unavailable';

export type SessionEndReason = 'expired' | 'signed-out-elsewhere';

export type SessionEndedPayload = { reason: SessionEndReason };

export const sessionEnded = createAction<SessionEndedPayload>(
	'session/sessionEnded',
);
