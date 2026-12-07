import { decodeJwtPayload } from '@/shared/lib';
import type { AuthRole, AuthUser } from '@/shared/types';

const isText = (value: unknown): value is string =>
	typeof value === 'string' && value !== '';

const isRole = (value: unknown): value is AuthRole =>
	value === 'USER' || value === 'ADMIN';

export function viewerFromToken(token: string): AuthUser | null {
	const payload = decodeJwtPayload(token);
	if (!payload) return null;

	const { sub, email, role } = payload;
	if (!isText(sub) || !isText(email) || !isRole(role)) return null;

	return { id: sub, email, role };
}
