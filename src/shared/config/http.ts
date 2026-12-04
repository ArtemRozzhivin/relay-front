export const HTTP_METHODS = {
	GET: 'GET',
	POST: 'POST',
	PUT: 'PUT',
	DELETE: 'DELETE',
	PATCH: 'PATCH',
} as const;

export type HttpMethod = (typeof HTTP_METHODS)[keyof typeof HTTP_METHODS];

/**
 * The HTTP statuses the Relay API and the session handlers answer. Branch on
 * Relay's `error.code` rather than on a status alone: a `429` is either a rate
 * limit (`TOO_MANY_REQUESTS`, with `Retry-After`) or a cap on the account
 * (no `Retry-After`), and the two are handled differently.
 */
export const HTTP_STATUS_CODES = {
	OK: 200,
	CREATED: 201,
	/** Every start, cancel and retry, and an idempotent replay. */
	ACCEPTED: 202,
	/** `POST /auth/logout`: no body at all. */
	NO_CONTENT: 204,
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	CONFLICT: 409,
	/** A JSON body over 60 000 bytes. */
	PAYLOAD_TOO_LARGE: 413,
	/** A body in a charset the API's parser can't read. */
	UNSUPPORTED_MEDIA_TYPE: 415,
	/** `IDEMPOTENCY_KEY_REUSED`, `UPLOAD_NOT_FOUND`. */
	UNPROCESSABLE_ENTITY: 422,
	TOO_MANY_REQUESTS: 429,
	INTERNAL_SERVER_ERROR: 500,
	/** The session handlers' "try again later": the API failed or didn't answer. */
	SERVICE_UNAVAILABLE: 503,
} as const;

export type HttpStatusCode =
	(typeof HTTP_STATUS_CODES)[keyof typeof HTTP_STATUS_CODES];
