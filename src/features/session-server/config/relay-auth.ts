// Long enough for an Argon2 check under load; short enough that a hung API doesn't hold every tab's refresh lock.
export const RELAY_AUTH_TIMEOUT_MS = 10_000;

// The API's own body limit: Next sets none on route handlers, and a larger body would only earn the API's 413.
export const LOGIN_BODY_MAX_BYTES = 60_000;
