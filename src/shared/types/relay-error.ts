/**
 * What went wrong with a request to the Relay API (or to this app's session
 * handlers), in one shape whatever failed. `getRelayError` in `@/shared/api`
 * builds it from anything a query, a mutation or `.unwrap()` rejects with.
 *
 * - `api` — the API answered with its error envelope. Branch on `code`.
 * - `network` — no answer at all: offline, DNS, CORS, a refused connection.
 * - `unknown` — anything else: an answer that isn't Relay's envelope (a
 *   proxy's HTML `502`, an empty `500`), or an error thrown in the client.
 */
export type RelayErrorKind = 'api' | 'network' | 'unknown';

/**
 * A failed request, normalised (C1, L2). Server-safe: this file imports
 * nothing, so `features/session-server` may use it.
 */
export type RelayError = {
	kind: RelayErrorKind;
	/** The HTTP status when there was an answer; `null` for `network`. */
	status: number | null;
	/**
	 * The API's `error.code` for `api`; `'NETWORK_ERROR'` for `network`;
	 * `'UNKNOWN_ERROR'` for `unknown`. Always a string, so
	 * `handledCodes.includes(error.code)` works for every kind.
	 */
	code: string;
	/**
	 * What to tell the user, from the code → copy map (`ERROR_COPY`), **without**
	 * the "Reference: …" line: show it beside `requestId`, as `ErrorState`
	 * does. Never a framework code's raw `error.message`. For one line with the
	 * reference folded in (a toast, a form), use `getErrorMessage`.
	 */
	message: string;
	/** `VALIDATION_FAILED`'s `error.details`; `[]` for every other error. */
	details: string[];
	/**
	 * The answer's `requestId`: the body's, else the `X-Request-Id` header's;
	 * `null` when there was no answer or neither carried one.
	 */
	requestId: string | null;
	/** `Retry-After` in seconds, when the answer carried a readable one. */
	retryAfterSeconds: number | null;
	/**
	 * A cap on the account: a `429` without `Retry-After` (`docs/relay/api.md`
	 * §1). Never retry it on a timer: a place frees when a job or pipeline
	 * finishes, a key is revoked or an upload slip turns 24 hours old.
	 */
	isCap: boolean;
};
