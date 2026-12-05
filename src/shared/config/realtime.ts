/**
 * Timing for live updates and the session, in milliseconds. Several lanes code
 * against these (`docs/specs/realtime.md`, `docs/specs/session.md`): change one
 * only by a CCR.
 */

/**
 * Batches socket-driven invalidations: a 5 000-product pipeline fires hundreds
 * of `job.updated` events, so refetch at most about once a second
 * (`docs/relay/integration.md:201-203`).
 */
export const INVALIDATION_BATCH_MS = 1000;

/**
 * Widens a list's `'LIST'` window to `max(1 s, loaded pages × 1 s)`: each
 * invalidation refetches every loaded page, so this keeps a list near 60 GETs
 * a minute against its route's 300-a-minute counter, shared by all tabs (L26).
 */
export const LIST_MS_PER_LOADED_PAGE = 1000;

/**
 * Reconnects the socket after a refresh answered `'unavailable'`:
 * socket.io-client never retries a refused handshake by itself
 * (`docs/relay/integration.md:172-185`).
 */
export const SOCKET_UNAVAILABLE_RETRY_MS = 5000;

/**
 * Refreshes this long before the access token's `exp`, so most requests never
 * meet a `401` and a slow refresh still lands in time
 * (`docs/relay/integration.md:103-104`).
 */
export const PROACTIVE_REFRESH_LEAD_MS = 60_000;

/**
 * Shows Offline after this long without a connection, so a short blip (an API
 * restart, a network hand-over) reads as Reconnecting… instead (U9a).
 */
export const OFFLINE_AFTER_MS = 30_000;

/**
 * Retries a refresh that answered `'unavailable'` while the token is still
 * valid, no faster: refreshes share 60 a minute per address, and once deployed
 * every user signs in through the Next server's one address
 * (`docs/relay/integration.md:52-58`).
 */
export const REFRESH_RETRY_MS = 15_000;

/**
 * The browser's deadline for its own refresh request. The refresh runs inside
 * the `relay-refresh` lock that every tab's requests wait on, so a stalled
 * request must not hold it for good. Above the handler's 10 s API timeout, so
 * a responsive handler always answers first (`docs/specs/session.md` §6).
 */
export const REFRESH_CLIENT_TIMEOUT_MS = 15_000;

/**
 * Shows "Finishing import…" once a running import's progress has stood still
 * this long: it writes its report and fans out without an event, while its
 * progress otherwise ticks up to twice a second (R14).
 */
export const IMPORT_QUIET_MS = 10_000;
