// The API's own body limit: Next sets none on route handlers, and a larger body would only earn the API's 413.
export const LOGIN_BODY_MAX_BYTES = 60_000;
