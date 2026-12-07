import type { AuthRole } from '@/shared/types';

const ROLES: Record<AuthRole, true> = { USER: true, ADMIN: true };

export const isAuthRole = (value: unknown): value is AuthRole =>
	typeof value === 'string' && Object.hasOwn(ROLES, value);
