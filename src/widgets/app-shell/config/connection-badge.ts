import type { SocketStatus } from '@/shared/api';
import type { BadgeTone } from '@/shared/ui';

export type ConnectionBadgeView = { label: string; tone: BadgeTone };

export const CONNECTION_BADGE: Record<
	SocketStatus,
	ConnectionBadgeView | null
> = {
	idle: null,
	// The first connect is usually instant; a badge for it would flash on every page load.
	connecting: null,
	live: { label: 'Live', tone: 'done' },
	reconnecting: { label: 'Reconnecting…', tone: 'retrying' },
	offline: { label: 'Offline', tone: 'failed' },
};
