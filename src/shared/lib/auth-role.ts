import { AUTH_ROLES, type AuthRole } from '@/shared/types';

const AUTH_ROLE_SET: ReadonlySet<unknown> = new Set(AUTH_ROLES);

export const isAuthRole = (value: unknown): value is AuthRole =>
	AUTH_ROLE_SET.has(value);
