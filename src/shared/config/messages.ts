export const UNKNOWN_ERROR_MESSAGE = 'Something went wrong. Please try again.';

export const NETWORK_ERROR_MESSAGE =
	"Can't reach Relay. Check your connection.";

export const VALIDATION_ERROR_MESSAGE = "Some fields aren't valid.";

export const SESSION_ENDED_MESSAGE =
	'Your session has ended. Please sign in again.';

export const RATE_LIMIT_FALLBACK_MESSAGE =
	'Too many requests — try again shortly.';

const MINUTES_FROM_SECONDS = 120;

export function formatRetryAfter(seconds: number): string {
	const whole = Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;

	if (whole < MINUTES_FROM_SECONDS) return `${whole} s`;
	return `${Math.ceil(whole / 60)} min`;
}

export function rateLimitMessage(seconds?: number | null): string {
	if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
		return RATE_LIMIT_FALLBACK_MESSAGE;
	}
	return `Too many requests — try again in ${formatRetryAfter(seconds)}.`;
}

export function referenceLabel(requestId: string): string {
	return `Reference: ${requestId}`;
}

export function referenceErrorMessage(requestId?: string | null): string {
	const id = requestId?.trim();
	if (!id) return UNKNOWN_ERROR_MESSAGE;
	return `Something went wrong. ${referenceLabel(id)}`;
}
