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

export type ErrorCopy =
	| { readonly kind: 'text'; readonly text: string }
	| { readonly kind: 'server-message'; readonly fallback: string }
	| { readonly kind: 'retry-after' }
	| { readonly kind: 'reference' };

export type ErrorCopyKind = ErrorCopy['kind'];

export const UPLOADS_PER_DAY = 20;

const text = (value: string): ErrorCopy => ({ kind: 'text', text: value });
const REFERENCE: ErrorCopy = { kind: 'reference' };

// Framework codes never use `server-message`: their `error.message` is raw framework text.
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
	API_KEY_DISABLED: text('This key is switched off on your plan.'),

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

	IDEMPOTENCY_KEY_REUSED: text(UNKNOWN_ERROR_MESSAGE),
	UPLOAD_NOT_FOUND: text(
		"The upload didn't finish, or has expired. Please choose the file again.",
	),

	TOO_MANY_REQUESTS: { kind: 'retry-after' },
	TOO_MANY_UNFINISHED_JOBS: {
		kind: 'server-message',
		fallback:
			'Too many jobs of this type are unfinished. Try again when one of them finishes.',
	},
	TOO_MANY_RUNNING_PIPELINES: text(
		'A pipeline is already running. Wait for it to finish.',
	),
	TOO_MANY_UPLOADS: text(
		`You've reached today's upload limit (${UPLOADS_PER_DAY} in 24 hours).`,
	),
	TOO_MANY_API_KEYS: {
		kind: 'server-message',
		fallback: 'Revoke a key to create a new one.',
	},
	ALREADY_SUBSCRIBED: text('Your account is already on Pro.'),
	NO_SUBSCRIPTION: {
		kind: 'server-message',
		fallback: 'Stripe has no subscription for this account.',
	},
	BILLING_DISABLED: text('Billing is off on this server.'),

	INTERNAL_ERROR: REFERENCE,
	SERVICE_UNAVAILABLE: text(NETWORK_ERROR_MESSAGE),
} as const satisfies Record<ApiErrorCode, ErrorCopy>;

export function getErrorCopy(code: string): ErrorCopy {
	return isApiErrorCode(code)
		? ERROR_COPY[code]
		: ERROR_COPY[API_ERROR_CODES.INTERNAL_ERROR];
}

export type ErrorCopyContext = {
	readonly message?: string | null;
	readonly requestId?: string | null;
	readonly retryAfterSeconds?: number | null;
};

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
