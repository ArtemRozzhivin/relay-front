import { type RefreshResult, refreshSession } from '@/shared/api';
import type { SignedIn } from '@/shared/types';

export type StartupAnswer =
	Exclude<RefreshResult, SignedIn> | Pick<SignedIn, 'user'>;

// Module scope, not component state: Strict Mode mounts the gate twice, and each refresh spends a single-use cookie.
let startup: Promise<StartupAnswer> | null = null;

// Kept for the tab's life, so without the token: the holder is its only home.
const withoutToken = (result: RefreshResult): StartupAnswer =>
	typeof result === 'string' ? result : { user: result.user };

export function refreshOnStartup(): Promise<StartupAnswer> {
	startup ??= refreshSession().then(withoutToken);
	return startup;
}

export function retryStartupRefresh(): Promise<StartupAnswer> {
	startup = refreshSession().then(withoutToken);
	return startup;
}

export function resetStartupRefreshForTests(): void {
	startup = null;
}
