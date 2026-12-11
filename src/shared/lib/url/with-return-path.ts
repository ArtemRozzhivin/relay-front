import { ROUTING_PATH } from '@/shared/config';

import { safeReturnPath } from './safe-return-path';

export const RETURN_PATH_PARAM = 'next';

export function withReturnPath(path: string, returnPath: string): string {
	return `${path}?${new URLSearchParams({ [RETURN_PATH_PARAM]: returnPath })}`;
}

// Only a next that sign-in would follow is passed on; anything else is dropped.
export function withSafeReturnPath(path: string, next: string | null): string {
	const safe = safeReturnPath(next);
	return safe === ROUTING_PATH.HOME ? path : withReturnPath(path, safe);
}
