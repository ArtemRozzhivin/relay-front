import type { AuthRole, AuthUser } from '@/shared/types';

export type { SessionEndReason } from '@/shared/api';

export type Role = AuthRole;

export type Viewer = AuthUser & { createdAt?: string };

export const SESSION_STATUSES = [
	'unknown',
	'signed-in',
	'signed-out',
	'unavailable',
] as const;

export type SessionStatus = (typeof SESSION_STATUSES)[number];
