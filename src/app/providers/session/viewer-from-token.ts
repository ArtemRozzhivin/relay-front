import { decodeJwtPayload, isAuthRole } from '@/shared/lib';
import type { AuthUser } from '@/shared/types';

const isText = (value: unknown): value is string =>
	typeof value === 'string' && value !== '';

export function viewerFromToken(token: string): AuthUser | null {
	const payload = decodeJwtPayload(token);
	if (!payload) return null;

	const { sub, email, role } = payload;
	if (!isText(sub) || !isText(email) || !isAuthRole(role)) return null;

	return { id: sub, email, role };
}
