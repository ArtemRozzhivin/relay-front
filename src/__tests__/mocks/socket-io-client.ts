/**
 * A `socket.io-client` stand-in (C10) for the realtime provider's tests
 * (F3.4). Use it as the whole module:
 *
 * ```ts
 * vi.mock('socket.io-client', () => import('@/__tests__/mocks/socket-io-client'));
 * import { lastFakeSocket } from '@/__tests__/mocks/socket-io-client';
 * ```
 *
 * `io()` returns a `FakeSocket` and records it; the test then plays the
 * server and the network with the `simulate*` helpers. As in socket.io-client
 * 4.8.4, the socket and its Manager (`socket.io`) are **separate** emitters:
 * `connect`, `disconnect` and `connect_error` fire on the socket,
 * `reconnect_attempt`, `reconnect_error`, `reconnect_failed` and `reconnect`
 * only on the Manager (`node_modules/socket.io-client/build/esm/manager.js:324,
 * 333, 341, 365`; `docs/specs/realtime.md` §3), so a listener on the wrong
 * object never runs, here as in the browser.
 *
 * The setup calls `resetSocketIoMock()` after each test. Only types come from
 * the real package: a runtime import would resolve to this mock.
 */
import type { ManagerOptions, SocketOptions } from 'socket.io-client';
import { vi } from 'vitest';

type Listener = (...args: never[]) => void;

type IoOptions = Partial<ManagerOptions & SocketOptions>;

/** What `auth` may be: socket.io-client calls a function on every handshake. */
type AuthOption =
	Record<string, unknown> | ((callback: (data: object) => void) => void);

/**
 * The emitter half of socket.io's `Emitter` (`@socket.io/component-emitter`):
 * `on`, `once`, `off`, `removeAllListeners`, `listeners`, `hasListeners`.
 * `fire` delivers an event to the listeners, as the library would.
 */
export class FakeEmitter {
	private readonly listenersByEvent = new Map<string, Listener[]>();

	on(event: string, listener: Listener): this {
		const current = this.listenersByEvent.get(event) ?? [];
		this.listenersByEvent.set(event, [...current, listener]);
		return this;
	}

	once(event: string, listener: Listener): this {
		const wrapper = ((...args: never[]) => {
			this.off(event, wrapper);
			listener(...args);
		}) as Listener & { original?: Listener };
		wrapper.original = listener;
		return this.on(event, wrapper);
	}

	/** With no event, removes every listener; with no listener, every one of that event. */
	off(event?: string, listener?: Listener): this {
		if (event === undefined) {
			this.listenersByEvent.clear();
			return this;
		}
		if (listener === undefined) {
			this.listenersByEvent.delete(event);
			return this;
		}

		const kept = (this.listenersByEvent.get(event) ?? []).filter(
			(current) =>
				current !== listener &&
				(current as { original?: Listener }).original !== listener,
		);
		if (kept.length > 0) this.listenersByEvent.set(event, kept);
		else this.listenersByEvent.delete(event);
		return this;
	}

	removeListener(event?: string, listener?: Listener): this {
		return this.off(event, listener);
	}

	removeAllListeners(event?: string): this {
		return this.off(event);
	}

	listeners(event: string): Listener[] {
		return [...(this.listenersByEvent.get(event) ?? [])];
	}

	hasListeners(event: string): boolean {
		return this.listeners(event).length > 0;
	}

	/** Every event that has a listener now: proves a teardown removed them all. */
	eventNames(): string[] {
		return [...this.listenersByEvent.keys()];
	}

	/**
	 * Calls each listener of `event` with `args`, on a snapshot, so a listener
	 * that removes itself doesn't skip the next one.
	 */
	fire(event: string, ...args: unknown[]): void {
		for (const listener of this.listeners(event)) {
			(listener as (...values: unknown[]) => void)(...args);
		}
	}
}

/**
 * The Manager (`socket.io`): the connection under the socket, and the only
 * object the `reconnect_*` events fire on.
 */
export class FakeManager extends FakeEmitter {
	constructor(
		/** The origin the socket was opened on, e.g. `http://localhost:3000`. */
		readonly uri: string,
		readonly opts: IoOptions,
	) {
		super();
	}

	/** `reconnect_attempt`, before each retry (`manager.js:333`). */
	simulateReconnectAttempt(attempt = 1): void {
		this.fire('reconnect_attempt', attempt);
	}

	/** `reconnect_error`, a retry failed (`manager.js:341`). */
	simulateReconnectError(error: Error = new Error('xhr poll error')): void {
		this.fire('reconnect_error', error);
	}

	/** `reconnect_failed`, out of attempts (`manager.js:324`). */
	simulateReconnectFailed(): void {
		this.fire('reconnect_failed');
	}

	/** `reconnect`, the transport reopened (`manager.js:365`); the namespace handshake still follows. */
	simulateReconnect(attempt = 1): void {
		this.fire('reconnect', attempt);
	}
}

/**
 * The socket `io()` returns. It models what the realtime provider reads:
 * `connected`, `disconnected`, `active` (subscribed to its Manager: true from
 * `connect()` until `disconnect()`, a server disconnect or a refused
 * handshake), `id`, `auth`, `io`. `connect` and `disconnect` are `vi.fn`s.
 * The client never emits (RT-16): anything passed to `emit` is kept in
 * `emitted`, so a test can assert it stays empty.
 */
export class FakeSocket extends FakeEmitter {
	/** The Manager: listen here for `reconnect_*`. */
	readonly io: FakeManager;
	/** The namespace, e.g. `/events`. */
	readonly nsp: string;
	auth: AuthOption | undefined;
	id: string | undefined = undefined;
	connected = false;
	/** What each handshake's `auth` sent, in order: one per `simulateConnect`. */
	readonly handshakes: object[] = [];
	/** Everything the code under test emitted: should stay `[]`. */
	readonly emitted: { event: string; args: unknown[] }[] = [];

	private subscribed = false;

	constructor(uri: string, opts: IoOptions) {
		super();
		const url = new URL(uri);
		this.nsp = url.pathname === '' ? '/' : url.pathname;
		this.io = new FakeManager(url.origin, opts);
		this.auth = opts.auth as AuthOption | undefined;
	}

	/** Whether the Manager will reconnect it (`socket.js:172-174`). */
	get active(): boolean {
		return this.subscribed;
	}

	get disconnected(): boolean {
		return !this.connected;
	}

	/** Starts connecting; the test completes it with `simulateConnect()`. */
	readonly connect = vi.fn((): this => {
		this.subscribed = true;
		return this;
	});

	readonly open = this.connect;

	/**
	 * Stops for good: `active` turns false, and `disconnect` fires with
	 * `io client disconnect` only if it was connected (`socket.js:647-658`).
	 */
	readonly disconnect = vi.fn((): this => {
		const wasConnected = this.connected;
		this.subscribed = false;
		if (wasConnected) this.drop('io client disconnect');
		return this;
	});

	readonly close = this.disconnect;

	emit(event: string, ...args: unknown[]): this {
		this.emitted.push({ event, args });
		return this;
	}

	/**
	 * The server accepted the handshake: runs `auth` as socket.io-client does
	 * on every open (its payload goes to `handshakes`), then `connected`, an
	 * `id` and `connect`.
	 *
	 * @throws Error when `connect()` wasn't called: a real socket never
	 *   connects on its own with `autoConnect: false`.
	 */
	simulateConnect(id = 'fake-socket-id'): void {
		if (!this.subscribed) {
			throw new Error(
				'FakeSocket: call socket.connect() before simulateConnect()',
			);
		}

		this.handshakes.push(this.runAuth());
		this.id = id;
		this.connected = true;
		this.fire('connect');
	}

	/**
	 * The connection dropped. `transport close`, `ping timeout` and the like
	 * leave the socket `active` (the Manager retries); `io server disconnect`
	 * makes it inactive, as the library does (`socket.js:612-615`).
	 */
	simulateDisconnect(reason = 'transport close'): void {
		if (reason === 'io server disconnect') this.subscribed = false;
		this.drop(reason);
	}

	/**
	 * The namespace refused the handshake (a `CONNECT_ERROR` packet, e.g. an
	 * expired token): the socket is destroyed, `active` turns false and
	 * `connect_error` fires; socket.io-client won't retry it
	 * (`socket.js:502-506`).
	 */
	simulateHandshakeRefused(message = 'unauthorized'): void {
		this.subscribed = false;
		this.connected = false;
		this.fire('connect_error', new Error(message));
	}

	/**
	 * The transport failed while not connected (`xhr poll error`, a CORS
	 * refusal): `connect_error` fires and the socket stays `active`, since the
	 * Manager keeps retrying.
	 */
	simulateTransportError(message = 'xhr poll error'): void {
		this.fire('connect_error', new Error(message));
	}

	/**
	 * A server event, e.g. `job.updated`, delivered to the socket's listeners.
	 *
	 * @throws Error when not connected: the server reaches only a connected
	 *   socket.
	 */
	serverEmit(event: string, ...args: unknown[]): void {
		if (!this.connected) {
			throw new Error(
				`FakeSocket: '${event}' sent to a socket that isn't connected`,
			);
		}
		this.fire(event, ...args);
	}

	private drop(reason: string): void {
		this.connected = false;
		this.id = undefined;
		this.fire('disconnect', reason);
	}

	private runAuth(): object {
		if (typeof this.auth !== 'function') return this.auth ?? {};

		let sent: object = {};
		this.auth((data) => {
			sent = data;
		});
		return sent;
	}
}

const sockets: FakeSocket[] = [];

/**
 * The mocked `io(uri, opts)`: a new `FakeSocket` (and Manager) per call,
 * connecting at once unless `autoConnect: false`. A `vi.fn`, so
 * `expect(io).toHaveBeenCalledWith(...)` works.
 */
export const io = vi.fn((uri: string, opts: IoOptions = {}): FakeSocket => {
	const socket = new FakeSocket(uri, opts);
	sockets.push(socket);
	if (opts.autoConnect !== false) socket.connect();
	return socket;
});

export { io as connect, io as default };
export { FakeManager as Manager, FakeSocket as Socket };

/** Every socket `io()` made since the last reset, oldest first. */
export function fakeSockets(): readonly FakeSocket[] {
	return [...sockets];
}

/**
 * The socket `io()` made last.
 *
 * @throws Error when `io()` hasn't been called since the last reset.
 */
export function lastFakeSocket(): FakeSocket {
	const socket = sockets.at(-1);
	if (!socket) throw new Error('io() has not been called');
	return socket;
}

/** Forgets every socket and `io`'s calls. The setup runs it after each test. */
export function resetSocketIoMock(): void {
	sockets.length = 0;
	io.mockClear();
}
