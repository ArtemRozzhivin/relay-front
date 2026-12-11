import { decodeJwtPayload, isAuthRole, isText } from '@/shared/lib';
import type { AuthUser } from '@/shared/types';

export function viewerFromToken(token: string): AuthUser | null {
	const payload = decodeJwtPayload(token);
	if (!payload) return null;

	const { sub, email, role } = payload;
	if (!isText(sub) || !isText(email) || !isAuthRole(role)) return null;

	return { id: sub, email, role };
}
