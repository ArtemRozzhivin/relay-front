import { io, type Socket } from 'socket.io-client';

import { API_ROUTES, getPublicApiBaseUrl } from '@/shared/config';

import { getAccessToken } from '../session';

/**
 * What the API's `/events` namespace sends, event name → listener. `shared`
 * can't name the payload (`JobUpdatedEvent` is `@/entities/job`), so the
 * default lets a listener declare its own parameter type.
 */
export type RelaySocketEvents = Record<string, (...args: never[]) => void>;

/**
 * The socket on the API's `/events` namespace. It only listens: the emit map
 * is empty, so `socket.emit(…)` doesn't type-check (RT-16). The gateway has
 * no message handlers and takes the room from the verified token
 * (`relay-api/src/events/events.gateway.ts:67-79`).
 * Connection events (`connect`, `disconnect`, `connect_error`) are on the
 * socket; `reconnect_*` only on its Manager, `socket.io`
 * (`docs/specs/realtime.md` §3).
 */
export type RelaySocket<
	ServerEvents extends RelaySocketEvents = RelaySocketEvents,
> = Socket<ServerEvents, Record<never, never>>;

/**
 * Creates the tab's socket to the Relay API (RT-01, RT-02;
 * `docs/specs/realtime.md` §1, `docs/relay/integration.md` §2).
 *
 * - **Where:** `NEXT_PUBLIC_API_URL` + `/events`, straight to the API, never
 *   through a Next rewrite. The path, the transports (polling, then
 *   WebSocket), the reconnection backoff and `withCredentials` (off) stay
 *   socket.io's defaults; the namespace is the gateway's
 *   (`relay-api/src/events/events.gateway.ts:27`).
 * - **Token:** `auth` is a function, so every handshake (the first and every
 *   reconnect) reads the token held **now**, the one after a refresh included
 *   (socket.io-client calls it on every open,
 *   `node_modules/socket.io-client/build/esm/socket.js:405-414`). It goes as
 *   `auth.token`, without `Bearer`, never in the URL
 *   (`relay-api/src/events/events.gateway.ts:44-64`). A fixed object would
 *   fail the first reconnect once that token expired (15 minutes by
 *   default, `relay-api/src/config/env.schema.ts:101`), and socket.io-client
 *   never retries a refused handshake.
 * - **Not connected:** `autoConnect: false`, so the caller (the realtime
 *   provider, F3.4) attaches its listeners to the socket and its Manager
 *   before it calls `connect()`.
 *
 * Call it once per signed-in session: the provider disposes the socket
 * (`disconnect()`) when the session leaves `signed-in` and creates a new one
 * for the next sign-in. Each later call gets its own Manager: socket.io-client
 * reuses a cached Manager only for a namespace it hasn't opened yet
 * (`node_modules/socket.io-client/build/esm/index.js:18-31`).
 *
 * @typeParam ServerEvents - The events the caller listens for, e.g.
 *   `{ 'job.updated': (event: JobUpdatedEvent) => void }`.
 * @returns A socket that isn't connected yet.
 */
export function createRelaySocket<
	ServerEvents extends RelaySocketEvents = RelaySocketEvents,
>(): RelaySocket<ServerEvents> {
	return io(getPublicApiBaseUrl() + API_ROUTES.SOCKET.NAMESPACE, {
		auth: (cb) => cb({ token: getAccessToken() }),
		autoConnect: false,
	});
}
