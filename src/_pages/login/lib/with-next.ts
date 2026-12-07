import { ROUTING_PATH } from '@/shared/config';
import { safeReturnPath } from '@/shared/lib';

// Only a next that sign-in would follow is passed on; anything else is dropped.
export function withNext(path: string, next: string | null): string {
	const safe = safeReturnPath(next);
	if (safe === ROUTING_PATH.HOME) return path;

	return `${path}?${new URLSearchParams({ next: safe })}`;
}
