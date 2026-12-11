import { decodeJwtPayload, isAuthRole } from '@/shared/lib';
import type { AuthUser } from '@/shared/types';

export function userFromAccessToken(accessToken: string): AuthUser | null {
	const claims = decodeJwtPayload(accessToken);
	if (!claims) return null;

	const { sub, email, role } = claims;
	if (typeof sub !== 'string' || sub === '') return null;
	if (typeof email !== 'string' || email === '') return null;
	if (!isAuthRole(role)) return null;

	return { id: sub, email, role };
}
