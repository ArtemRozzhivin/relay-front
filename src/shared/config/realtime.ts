export const INVALIDATION_BATCH_MS = 1000;

// Each invalidation refetches every loaded page; the route allows 300 a minute, shared by all tabs.
export const LIST_MS_PER_LOADED_PAGE = 1000;

// socket.io-client never retries a refused handshake on its own.
export const SOCKET_UNAVAILABLE_RETRY_MS = 5000;

export const PROACTIVE_REFRESH_LEAD_MS = 60_000;

export const OFFLINE_AFTER_MS = 30_000;

// No faster: every user refreshes through the Next server, and an address gets 60 refreshes a minute.
export const REFRESH_RETRY_MS = 15_000;

// Above the session handler's 10 s API timeout, so a responsive handler always answers first.
export const REFRESH_CLIENT_TIMEOUT_MS = 15_000;

// The logout handler may call the API three times in a row; cutting it short would leave its cookie set.
export const SIGN_OUT_CLIENT_TIMEOUT_MS = 3 * REFRESH_CLIENT_TIMEOUT_MS;

export const IMPORT_QUIET_MS = 10_000;
