import type { AuthUser } from '@/shared/types';

import { isAuthRole } from '../auth-role';
import { isText } from '../guards';
import { decodeJwtPayload, type JwtPayload } from './decode-jwt-payload';

export function readNumericClaim(
	claims: JwtPayload,
	name: string,
): number | null {
	const value = claims[name];
	return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function authUserFromToken(token: string): AuthUser | null {
	const claims = decodeJwtPayload(token);
	if (!claims) return null;

	const { sub, email, role } = claims;
	if (!isText(sub) || !isText(email) || !isAuthRole(role)) return null;

	return { id: sub, email, role };
}
