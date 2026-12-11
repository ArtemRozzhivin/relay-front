import type { ApiErrorResponse } from '@/shared/types';

const LABELS = {
	relay: 'Relay auth error',
	route: 'Session route error',
} as const;

// Only the code and requestId: an envelope's message and details are free text that can echo what was sent.
export function logSessionError(
	source: keyof typeof LABELS,
	{ error, requestId }: ApiErrorResponse,
): void {
	console.warn(LABELS[source], { code: error.code, requestId });
}
