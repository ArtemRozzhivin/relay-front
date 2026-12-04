/**
 * The generic copy every screen shares (`docs/relay/domain.md` §8). Per-code
 * copy is in `ERROR_COPY`; use these for what has no code of its own.
 */

/**
 * The retry copy: an error that isn't the user's fault and that another try
 * may clear (`IDEMPOTENCY_KEY_REUSED`, or an unexpected error whose reference
 * is shown on its own, as `ErrorState` does).
 */
export const UNKNOWN_ERROR_MESSAGE = 'Something went wrong. Please try again.';

/** No answer at all (offline, CORS, DNS), for queries and mutations alike. */
export const NETWORK_ERROR_MESSAGE =
	"Can't reach Relay. Check your connection.";

/** `VALIDATION_FAILED` details that name no form field. */
export const VALIDATION_ERROR_MESSAGE = "Some fields aren't valid.";

/** The session layer gave up: the refresh token is gone, expired or spent. */
export const SESSION_ENDED_MESSAGE =
	'Your session has ended. Please sign in again.';

/** A `TOO_MANY_REQUESTS` whose `Retry-After` is missing or unreadable. */
export const RATE_LIMIT_FALLBACK_MESSAGE =
	'Too many requests — try again shortly.';

// From two minutes on, seconds stop being readable ("try again in 3480 s"),
// and a block can last up to an hour: the API blocks the request that goes
// over, and every one after it, for the limit's whole window (L25, AD1).
const MINUTES_FROM_SECONDS = 120;

/**
 * Formats a `Retry-After` wait for people: whole seconds below 120 s, whole
 * minutes from 120 s.
 *
 * @param seconds - The wait, in seconds, as `Retry-After` gives it.
 * @returns `"59 s"`, `"2 min"`, `"60 min"`. Fractions round **up**, so the
 *   user never waits less than the API asked; a negative or non-finite wait
 *   reads as `"0 s"`.
 */
export function formatRetryAfter(seconds: number): string {
	const whole = Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;

	if (whole < MINUTES_FROM_SECONDS) return `${whole} s`;
	return `${Math.ceil(whole / 60)} min`;
}

/**
 * The `TOO_MANY_REQUESTS` copy: "Too many requests — try again in {N} s."
 *
 * @param seconds - The `Retry-After` wait in seconds; `null` or `undefined`
 *   when the answer carried none.
 * @returns The copy with the wait, or `RATE_LIMIT_FALLBACK_MESSAGE` when there
 *   is no positive wait to show.
 */
export function rateLimitMessage(seconds?: number | null): string {
	if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
		return RATE_LIMIT_FALLBACK_MESSAGE;
	}
	return `Too many requests — try again in ${formatRetryAfter(seconds)}.`;
}

/** "Reference: {requestId}", the line users quote when they report a problem. */
export function referenceLabel(requestId: string): string {
	return `Reference: ${requestId}`;
}

/**
 * The copy for anything unexpected: "Something went wrong. Reference:
 * {requestId}".
 *
 * @param requestId - The answer's `requestId` (body, else `X-Request-Id`).
 *   Leave it out where the reference is shown on its own line, as in
 *   `ErrorState`, so it isn't printed twice.
 * @returns The copy with the reference, or `UNKNOWN_ERROR_MESSAGE` without
 *   one.
 */
export function referenceErrorMessage(requestId?: string | null): string {
	const id = requestId?.trim();
	if (!id) return UNKNOWN_ERROR_MESSAGE;
	return `Something went wrong. ${referenceLabel(id)}`;
}
