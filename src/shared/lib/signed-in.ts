import type { SignedIn } from '@/shared/types';

import { isAuthRole } from './auth-role';
import { isRecord, isText } from './guards';

function isAuthUser(value: unknown): value is SignedIn['user'] {
	return (
		isRecord(value) &&
		isText(value.id) &&
		isText(value.email) &&
		isAuthRole(value.role) &&
		(value.createdAt === undefined || isText(value.createdAt))
	);
}

export function readSignedIn(body: unknown): SignedIn | null {
	if (!isRecord(body) || !isText(body.accessToken) || !isAuthUser(body.user)) {
		return null;
	}

	return { accessToken: body.accessToken, user: body.user };
}
