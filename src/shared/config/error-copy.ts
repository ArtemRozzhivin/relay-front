import {
	API_ERROR_CODES,
	type ApiErrorCode,
	isApiErrorCode,
} from './api-error-codes';
import {
	NETWORK_ERROR_MESSAGE,
	rateLimitMessage,
	referenceErrorMessage,
	SESSION_ENDED_MESSAGE,
	UNKNOWN_ERROR_MESSAGE,
	VALIDATION_ERROR_MESSAGE,
} from './messages';

/**
 * How the dashboard words one error code.
 *
 * - `text` — fixed copy, shown as written.
 * - `server-message` — the API's `error.message`, which it writes for the
 *   owner and which names the limit; `fallback` when the message is blank.
 *   Only domain codes may use it (see `ERROR_COPY`).
 * - `retry-after` — the rate-limit copy with the `Retry-After` wait.
 * - `reference` — a client bug or anything unexpected: generic copy with the
 *   `requestId`, so the user can quote it.
 */
export type ErrorCopy =
	| { readonly kind: 'text'; readonly text: string }
	| { readonly kind: 'server-message'; readonly fallback: string }
	| { readonly kind: 'retry-after' }
	| { readonly kind: 'reference' };

export type ErrorCopyKind = ErrorCopy['kind'];

const text = (value: string): ErrorCopy => ({ kind: 'text', text: value });
const REFERENCE: ErrorCopy = { kind: 'reference' };

/**
 * The one code → copy map (`docs/relay/domain.md` §8), complete for every
 * `API_ERROR_CODES` member (the `satisfies` check fails the build otherwise).
 *
 * **Why framework codes never echo `error.message`:** `api.md` calls the
 * message "safe to show", but that holds only for the API's own domain errors.
 * The codes Nest, the body parser, the rate limiter and the catch-all write
 * (`FRAMEWORK_ERROR_CODES`) carry raw framework text, e.g. `"Cannot GET
 * /jobz"`, a JSON parser's message, `"Forbidden"` or `"Internal server
 * error"` (`relay-api/src/common/filters/domain-exception.filter.ts:75-83,
 * 96-114`; AD2). So every framework code maps to fixed copy, a `Retry-After`
 * rule or the reference rule, and `server-message` is kept for domain codes
 * whose doc row says "use `error.message`".
 *
 * Deltas from `domain.md` §8: `PIPELINE_NOT_FOUND` has pipeline wording (U9c);
 * `SERVICE_UNAVAILABLE` (AD3; the session handlers' "try again later") reads
 * as the network copy. Screens add their own behaviour on top (a link to the
 * running pipeline, a refetch, a new `Idempotency-Key`); `getErrorMessage`
 * takes per-screen overrides.
 */
export const ERROR_COPY = {
	VALIDATION_FAILED: text(VALIDATION_ERROR_MESSAGE),
	BAD_REQUEST: REFERENCE,
	IDEMPOTENCY_KEY_REQUIRED: REFERENCE,
	IDEMPOTENCY_KEY_RESERVED: REFERENCE,

	UNAUTHORIZED: text(SESSION_ENDED_MESSAGE),
	INVALID_CREDENTIALS: text('Email or password is incorrect.'),
	INVALID_REFRESH_TOKEN: text(SESSION_ENDED_MESSAGE),

	FORBIDDEN: text("You don't have access to this page."),
	API_KEY_NOT_ALLOWED: REFERENCE,
	API_KEY_SCOPE_MISSING: REFERENCE,
	API_KEYS_DISABLED: text('API keys are turned off on this server.'),

	NOT_FOUND: REFERENCE,
	JOB_NOT_FOUND: text("This job doesn't exist, or isn't yours."),
	PIPELINE_NOT_FOUND: text("This pipeline doesn't exist, or isn't yours."),
	ERROR_REPORT_NOT_FOUND: text(
		"The error report has expired (they're kept 7 days).",
	),
	API_KEY_NOT_FOUND: text('This key no longer exists.'),

	EMAIL_ALREADY_REGISTERED: text(
		'An account with this email already exists. Sign in instead?',
	),
	JOB_NOT_DEAD_LETTERED: text('Only failed jobs can be retried.'),
	JOB_ALREADY_FINISHED: text('This job has already finished.'),
	JOB_NOT_CANCELLABLE: text("This step can't be cancelled."),

	PAYLOAD_TOO_LARGE: REFERENCE,
	UNSUPPORTED_MEDIA_TYPE: REFERENCE,

	// Not the user's fault, and the screen must make a new key (X-IDEM-03).
	IDEMPOTENCY_KEY_REUSED: text(UNKNOWN_ERROR_MESSAGE),
	UPLOAD_NOT_FOUND: text(
		"The upload didn't finish, or has expired. Please choose the file again.",
	),

	TOO_MANY_REQUESTS: { kind: 'retry-after' },
	// The API's message names the job type and its cap.
	TOO_MANY_UNFINISHED_JOBS: {
		kind: 'server-message',
		fallback:
			'Too many jobs of this type are unfinished. Try again when one of them finishes.',
	},
	TOO_MANY_RUNNING_PIPELINES: text(
		'A pipeline is already running. Wait for it to finish.',
	),
	TOO_MANY_UPLOADS: text(
		"You've reached today's upload limit (20 in 24 hours).",
	),
	TOO_MANY_API_KEYS: text('Revoke your current key to create a new one.'),

	INTERNAL_ERROR: REFERENCE,
	SERVICE_UNAVAILABLE: text(NETWORK_ERROR_MESSAGE),
} as const satisfies Record<ApiErrorCode, ErrorCopy>;

/**
 * The copy rule for any `error.code`, known or not.
 *
 * @param code - `error.code` from the envelope.
 * @returns Its `ERROR_COPY` entry; an unknown code gets `INTERNAL_ERROR`'s
 *   (generic copy with the reference), so a code the API adds later still
 *   reads sensibly.
 */
export function getErrorCopy(code: string): ErrorCopy {
	return isApiErrorCode(code)
		? ERROR_COPY[code]
		: ERROR_COPY[API_ERROR_CODES.INTERNAL_ERROR];
}

/** What an error answer carries that its copy may need. */
export type ErrorCopyContext = {
	/** `error.message`; read only for `server-message` codes. */
	readonly message?: string | null;
	/** The answer's `requestId`; leave it out where the UI shows it apart. */
	readonly requestId?: string | null;
	/** `Retry-After`, in seconds, when the answer had one. */
	readonly retryAfterSeconds?: number | null;
};

/**
 * The text to show for one error code, by its `ERROR_COPY` rule.
 *
 * @param code - `error.code` from the envelope; unknown codes are read as
 *   unexpected (generic copy with the reference).
 * @param context - The parts of the answer a rule may use. Missing parts fall
 *   back: no `Retry-After` → "try again shortly"; no `requestId` → the retry
 *   copy; a blank `server-message` → its fallback.
 * @returns Copy for a person; never a framework code's raw `error.message`.
 */
export function resolveErrorCopy(
	code: string,
	context: ErrorCopyContext = {},
): string {
	const copy = getErrorCopy(code);

	switch (copy.kind) {
		case 'text':
			return copy.text;
		case 'server-message':
			return context.message?.trim() || copy.fallback;
		case 'retry-after':
			return rateLimitMessage(context.retryAfterSeconds);
		case 'reference':
			return referenceErrorMessage(context.requestId);
	}
}
