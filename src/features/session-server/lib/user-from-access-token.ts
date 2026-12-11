import { decodeJwtPayload, isAuthRole, isText } from '@/shared/lib';
import type { AuthUser } from '@/shared/types';

export function userFromAccessToken(accessToken: string): AuthUser | null {
	const claims = decodeJwtPayload(accessToken);
	if (!claims) return null;

	const { sub, email, role } = claims;
	if (!isText(sub) || !isText(email) || !isAuthRole(role)) return null;

	return { id: sub, email, role };
}
