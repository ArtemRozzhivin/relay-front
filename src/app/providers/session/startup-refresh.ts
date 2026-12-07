import { type RefreshResult, refreshSession } from '@/shared/api';

// Module scope, not component state: Strict Mode mounts the gate twice, and each refresh spends a single-use cookie.
let startup: Promise<RefreshResult> | null = null;

export function refreshOnStartup(): Promise<RefreshResult> {
	startup ??= refreshSession();
	return startup;
}

export function retryStartupRefresh(): Promise<RefreshResult> {
	startup = refreshSession();
	return startup;
}

export function resetStartupRefreshForTests(): void {
	startup = null;
}
