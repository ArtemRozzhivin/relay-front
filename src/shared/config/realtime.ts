export const INVALIDATION_BATCH_MS = 1000;

// Each invalidation refetches every loaded page; the route allows 300 a minute, shared by all tabs.
export const LIST_MS_PER_LOADED_PAGE = 1000;

// socket.io-client never retries a refused handshake on its own.
export const SOCKET_UNAVAILABLE_RETRY_MS = 5000;

export const SOCKET_RETRY_FACTOR = 2;

// Each retry may spend a refresh, and every user shares the Next server's 60 refreshes a minute.
export const SOCKET_RETRY_MAX_MS = 60_000;

// Only a connection up this long resets the backoff: accept-then-drop would otherwise loop every 5 s.
export const SOCKET_STABLE_AFTER_MS = 10_000;

export const PROACTIVE_REFRESH_LEAD_MS = 60_000;

export const OFFLINE_AFTER_MS = 30_000;

// No faster: every user refreshes through the Next server, and an address gets 60 refreshes a minute.
export const REFRESH_RETRY_MS = 15_000;

export const IMPORT_QUIET_MS = 10_000;
