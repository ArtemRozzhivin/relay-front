import type { SocketStatus } from '@/shared/api';

export type ConnectionIndicator = 'live' | 'reconnecting' | 'offline';

export type ConnectionBadgeView = {
	label: string;
	indicator: ConnectionIndicator;
};

export const CONNECTION_BADGE: Record<
	SocketStatus,
	ConnectionBadgeView | null
> = {
	idle: null,
	// The first connect is usually instant; a badge for it would flash on every page load.
	connecting: null,
	live: { label: 'Live', indicator: 'live' },
	reconnecting: { label: 'Reconnecting…', indicator: 'reconnecting' },
	offline: { label: 'Offline', indicator: 'offline' },
};
